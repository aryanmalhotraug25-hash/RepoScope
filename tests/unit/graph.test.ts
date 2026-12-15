import { describe, expect, it } from 'vitest';
import type {
  AnalyzedDependency,
  AnalyzedFile,
  WorkspaceAnalysis,
} from '../../src/analyzer/analyzeWorkspace';
import type { Resolution } from '../../src/analyzer/resolver';
import { buildDependencyGraph } from '../../src/graph/graphBuilder';
import { detectCycles } from '../../src/graph/cycleDetection';
import type {
  DependencyEdge,
  DependencyGraph,
  FileNode,
} from '../../src/graph/types';

function makeDependency(
  specifier: string,
  resolution: Resolution,
  kind: AnalyzedDependency['kind'] = 'static-import'
): AnalyzedDependency {
  return {
    specifier,
    kind,
    line: 1,
    column: 1,
    resolution,
  };
}

function makeAnalysis(files: AnalyzedFile[]): WorkspaceAnalysis {
  return {
    files,
    summary: {
      fileCount: files.length,
      resolvedLocalDependencyCount: 0,
      externalDependencyCount: 0,
      unresolvedDependencyCount: 0,
      unsupportedAliasCount: 0,
      unreadableFileCount: 0,
    },
  };
}

function makeGraph(
  ids: string[],
  edges: DependencyEdge[]
): DependencyGraph {
  const nodes: FileNode[] = ids.map((id) => ({
    id,
    label: id.split('/').at(-1) ?? id,
    extension: id.slice(id.lastIndexOf('.')),
    dependencies: [],
    dependents: [],
  }));

  return { nodes, edges };
}

describe('buildDependencyGraph', () => {
  it('keeps isolated files and creates imported-to-importer edges', () => {
    const analysis = makeAnalysis([
      {
        id: 'src/index.ts',
        extension: '.ts',
        dependencies: [
          makeDependency('./helper', {
            status: 'resolved',
            target: 'src/helper.ts',
          }),
          makeDependency('react', {
            status: 'external',
            specifier: 'react',
          }),
          makeDependency('./missing', {
            status: 'unresolved',
            specifier: './missing',
          }),
        ],
      },
      {
        id: 'src/helper.ts',
        extension: '.ts',
        dependencies: [],
      },
      {
        id: 'src/unused.ts',
        extension: '.ts',
        dependencies: [],
      },
    ]);

    const graph = buildDependencyGraph(analysis);

    expect(graph.edges).toEqual([
      {
        source: 'src/helper.ts',
        target: 'src/index.ts',
        kind: 'static-import',
      },
    ]);
    expect(graph.nodes.map((node) => node.id)).toEqual([
      'src/helper.ts',
      'src/index.ts',
      'src/unused.ts',
    ]);
    expect(graph.nodes.find((node) => node.id === 'src/index.ts'))
      .toMatchObject({
        label: 'index.ts',
        dependencies: ['src/helper.ts'],
      });
    expect(graph.nodes.find((node) => node.id === 'src/helper.ts'))
      .toMatchObject({
        dependents: ['src/index.ts'],
      });
    expect(graph.nodes.find((node) => node.id === 'src/unused.ts'))
      .toMatchObject({
        dependencies: [],
        dependents: [],
      });
  });
});

describe('detectCycles', () => {
  it('returns sorted multi-file cycles and self-loops, but not acyclic files', () => {
    const graph = makeGraph(
      ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/self.ts', 'src/unused.ts'],
      [
        { source: 'src/a.ts', target: 'src/b.ts', kind: 'static-import' },
        { source: 'src/b.ts', target: 'src/c.ts', kind: 'static-import' },
        { source: 'src/c.ts', target: 'src/a.ts', kind: 'static-import' },
        {
          source: 'src/self.ts',
          target: 'src/self.ts',
          kind: 'static-import',
        },
        {
          source: 'src/unused.ts',
          target: 'src/a.ts',
          kind: 'static-import',
        },
      ]
    );

    expect(detectCycles(graph)).toEqual([
      ['src/a.ts', 'src/b.ts', 'src/c.ts'],
      ['src/self.ts'],
    ]);
  });

  it('returns an empty array when the graph has no cycles', () => {
    const graph = makeGraph(
      ['src/helper.ts', 'src/index.ts'],
      [
        {
          source: 'src/helper.ts',
          target: 'src/index.ts',
          kind: 'static-import',
        },
      ]
    );

    expect(detectCycles(graph)).toEqual([]);
  });
});