import { describe, expect, it } from 'vitest';
import type {
  AnalyzedFile,
  WorkspaceAnalysis,
} from '../../src/analyzer/analyzeWorkspace';
import { calculateProjectMetrics } from '../../src/metrics/projectMetrics';
import type { DependencyGraph, FileNode } from '../../src/graph/types';

function makeFile(id: string, extension: string): AnalyzedFile {
  return { id, extension, dependencies: [] };
}

function makeNode(
  id: string,
  dependencies: string[] = [],
  dependents: string[] = []
): FileNode {
  return {
    id,
    label: id.split('/').at(-1) ?? id,
    extension: id.slice(id.lastIndexOf('.')),
    dependencies,
    dependents,
  };
}

describe('calculateProjectMetrics', () => {
  it('counts files and directories and ranks the top five modules deterministically', () => {
    const files: AnalyzedFile[] = [
      makeFile('index.ts', '.ts'),
      makeFile('src/a.ts', '.ts'),
      makeFile('src/b.ts', '.ts'),
      makeFile('src/c.js', '.js'),
      makeFile('src/d.tsx', '.tsx'),
      makeFile('src/e.ts', '.ts'),
      makeFile('src/unused.jsx', '.jsx'),
    ];

    const analysis: WorkspaceAnalysis = {
      files,
      summary: {
        fileCount: 7,
        resolvedLocalDependencyCount: 8,
        externalDependencyCount: 2,
        unresolvedDependencyCount: 1,
        unsupportedAliasCount: 0,
        unreadableFileCount: 1,
      },
    };

    const graph: DependencyGraph = {
      nodes: [
        makeNode('index.ts', ['src/a.ts', 'src/b.ts'], ['src/e.ts']),
        makeNode('src/a.ts', ['index.ts']),
        makeNode('src/b.ts', ['index.ts']),
        makeNode('src/c.js', ['index.ts']),
        makeNode('src/d.tsx', ['index.ts']),
        makeNode('src/e.ts', ['index.ts']),
        makeNode('src/unused.jsx'),
      ],
      edges: [
        { source: 'src/a.ts', target: 'index.ts', kind: 'static-import' },
        { source: 'src/b.ts', target: 'index.ts', kind: 'static-import' },
        { source: 'src/e.ts', target: 'index.ts', kind: 'static-import' },
        { source: 'index.ts', target: 'src/a.ts', kind: 'static-import' },
        { source: 'index.ts', target: 'src/b.ts', kind: 'static-import' },
        { source: 'index.ts', target: 'src/c.js', kind: 'static-import' },
      ],
    };

    const metrics = calculateProjectMetrics(
      analysis,
      graph,
      [['src/cycle-a.ts', 'src/cycle-b.ts'], ['src/self.ts']]
    );

    expect(metrics).toEqual({
      fileCount: 7,
      edgeCount: 6,
      isolatedFileCount: 1,
      cycleCount: 2,
      filesByExtension: {
        '.js': 1,
        '.jsx': 1,
        '.ts': 4,
        '.tsx': 1,
      },
      filesByDirectory: {
        '(root)': 1,
        src: 6,
      },
      highDegreeModules: [
        {
          id: 'index.ts',
          dependencyCount: 2,
          dependentCount: 1,
          totalDegree: 3,
        },
        {
          id: 'src/a.ts',
          dependencyCount: 1,
          dependentCount: 0,
          totalDegree: 1,
        },
        {
          id: 'src/b.ts',
          dependencyCount: 1,
          dependentCount: 0,
          totalDegree: 1,
        },
        {
          id: 'src/c.js',
          dependencyCount: 1,
          dependentCount: 0,
          totalDegree: 1,
        },
        {
          id: 'src/d.tsx',
          dependencyCount: 1,
          dependentCount: 0,
          totalDegree: 1,
        },
      ],
      resolvedImportCount: 8,
      externalImportCount: 2,
      unresolvedImportCount: 1,
      unsupportedAliasCount: 0,
      unreadableFileCount: 1,
    });
  });
});