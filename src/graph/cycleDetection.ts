import type { DependencyGraph } from './types';

export function detectCycles(graph: DependencyGraph): string[][] {
  const adjacency = new Map<string, string[]>();

  for (const node of graph.nodes) {
    adjacency.set(node.id, []);
  }

  for (const edge of graph.edges) {
    const neighbors = adjacency.get(edge.source);

    if (neighbors && adjacency.has(edge.target)) {
      neighbors.push(edge.target);
    }
  }

  // Remove duplicate neighbors and sort for deterministic results.
  for (const [nodeId, neighbors] of adjacency) {
    adjacency.set(nodeId, [...new Set(neighbors)].sort());
  }

  let nextIndex = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cycles: string[][] = [];

  function visit(nodeId: string): void {
    indices.set(nodeId, nextIndex);
    lowLinks.set(nodeId, nextIndex);
    nextIndex++;

    stack.push(nodeId);
    onStack.add(nodeId);

    for (const neighborId of adjacency.get(nodeId) ?? []) {
      if (!indices.has(neighborId)) {
        visit(neighborId);
        lowLinks.set(
          nodeId,
          Math.min(lowLinks.get(nodeId)!, lowLinks.get(neighborId)!)
        );
      } else if (onStack.has(neighborId)) {
        lowLinks.set(
          nodeId,
          Math.min(lowLinks.get(nodeId)!, indices.get(neighborId)!)
        );
      }
    }

    if (lowLinks.get(nodeId) !== indices.get(nodeId)) {
      return;
    }

    const component: string[] = [];
    let member: string;

    do {
      member = stack.pop()!;
      onStack.delete(member);
      component.push(member);
    } while (member !== nodeId);

    const isSelfLoop = (adjacency.get(nodeId) ?? []).includes(nodeId);

    if (component.length > 1 || isSelfLoop) {
      cycles.push(component.sort());
    }
  }

  for (const nodeId of [...adjacency.keys()].sort()) {
    if (!indices.has(nodeId)) {
      visit(nodeId);
    }
  }

  return cycles.sort((a, b) => a[0].localeCompare(b[0]));
}