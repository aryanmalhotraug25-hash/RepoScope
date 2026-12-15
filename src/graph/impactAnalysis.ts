import type { DependencyGraph } from './types';

export interface ImpactResult {
  changedFile: string;
  directDependents: string[];
  /** Dependents beyond the direct importers. */
  transitiveDependents: string[];
}

export function analyzeImpact(
  graph: DependencyGraph,
  changedFileId: string
): ImpactResult {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const selectedNode = nodesById.get(changedFileId);

  if (!selectedNode) {
    return {
      changedFile: changedFileId,
      directDependents: [],
      transitiveDependents: [],
    };
  }

  // Do not report the selected file itself, even if it has a self-loop.
  const directDependents = [...new Set(selectedNode.dependents)]
    .filter((id) => id !== changedFileId && nodesById.has(id))
    .sort();

  const directSet = new Set(directDependents);
  const visited = new Set<string>([changedFileId]);
  const queue = [...directDependents];
  const allDependents = new Set<string>();

  // BFS follows imported → importer edges to discover transitive impact.
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const currentId = queue[cursor];

    if (visited.has(currentId)) {
      continue;
    }

    visited.add(currentId);
    allDependents.add(currentId);

    for (const dependentId of nodesById.get(currentId)?.dependents ?? []) {
      if (!visited.has(dependentId)) {
        queue.push(dependentId);
      }
    }
  }

  const transitiveDependents = [...allDependents]
    .filter((id) => !directSet.has(id))
    .sort();

  return {
    changedFile: changedFileId,
    directDependents,
    transitiveDependents,
  };
}