import { describe, expect, it } from 'vitest';
import { analyzeImpact } from '../../src/graph/impactAnalysis';
import type { DependencyGraph, FileNode } from '../../src/graph/types';

function makeNode(id: string, dependents: string[] = []): FileNode {
  return {
    id,
    label: id.split('/').at(-1) ?? id,
    extension: id.slice(id.lastIndexOf('.')),
    dependencies: [],
    dependents,
  };
}

function makeGraph(nodes: FileNode[]): DependencyGraph {
  return {
    nodes,
    edges: [],
  };
}

describe('analyzeImpact', () => {
  it('separates direct from transitive dependents', () => {
    const graph = makeGraph([
      makeNode('src/component.tsx', ['src/helper.ts']),
      makeNode('src/helper.ts', ['index.js']),
      makeNode('index.js'),
    ]);

    expect(analyzeImpact(graph, 'src/component.tsx')).toEqual({
      changedFile: 'src/component.tsx',
      directDependents: ['src/helper.ts'],
      transitiveDependents: ['index.js'],
    });
  });

  it('returns empty dependents when the changed file is not in the graph', () => {
    const graph = makeGraph([makeNode('src/helper.ts')]);

    expect(analyzeImpact(graph, 'src/missing.ts')).toEqual({
      changedFile: 'src/missing.ts',
      directDependents: [],
      transitiveDependents: [],
    });
  });

  it('does not report a self-loop as an affected file', () => {
    const graph = makeGraph([
      makeNode('src/self.ts', ['src/self.ts']),
    ]);

    expect(analyzeImpact(graph, 'src/self.ts')).toEqual({
      changedFile: 'src/self.ts',
      directDependents: [],
      transitiveDependents: [],
    });
  });

  it('handles a diamond-shaped dependency graph without duplicates', () => {
    const graph = makeGraph([
      makeNode('src/base.ts', ['src/b.ts', 'src/a.ts', 'src/a.ts']),
      makeNode('src/a.ts', ['src/shared.ts']),
      makeNode('src/b.ts', ['src/shared.ts']),
      makeNode('src/shared.ts', ['src/end.ts']),
      makeNode('src/end.ts'),
    ]);

    expect(analyzeImpact(graph, 'src/base.ts')).toEqual({
      changedFile: 'src/base.ts',
      directDependents: ['src/a.ts', 'src/b.ts'],
      transitiveDependents: ['src/end.ts', 'src/shared.ts'],
    });
  });
});