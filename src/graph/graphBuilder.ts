import * as path from 'node:path';
import type { WorkspaceAnalysis } from '../analyzer/analyzeWorkspace';
import type { DependencyEdge, DependencyGraph, FileNode } from './types';

export function buildDependencyGraph(
  analysis: WorkspaceAnalysis
): DependencyGraph {
  const nodes = new Map<string, FileNode>();

  // Keep every scanned file, including isolated files.
  for (const file of analysis.files) {
    nodes.set(file.id, {
      id: file.id,
      label: path.posix.basename(file.id),
      extension: file.extension,
      dependencies: [],
      dependents: [],
    });
  }

  const edges: DependencyEdge[] = [];
  const seenEdges = new Set<string>();

  for (const importer of analysis.files) {
    for (const dependency of importer.dependencies) {
      if (dependency.resolution.status !== 'resolved') {
        continue;
      }

      const importerNode = nodes.get(importer.id);
      const importedNode = nodes.get(dependency.resolution.target);

      if (!importerNode || !importedNode) {
        continue;
      }

      // Graph direction is imported module → importing module.
      const edgeKey =
        `${importedNode.id}\0${importerNode.id}\0${dependency.kind}`;

      if (seenEdges.has(edgeKey)) {
        continue;
      }
      seenEdges.add(edgeKey);

      edges.push({
        source: importedNode.id,
        target: importerNode.id,
        kind: dependency.kind,
      });

      if (!importerNode.dependencies.includes(importedNode.id)) {
        importerNode.dependencies.push(importedNode.id);
      }
      if (!importedNode.dependents.includes(importerNode.id)) {
        importedNode.dependents.push(importerNode.id);
      }
    }
  }

  const sortedNodes = [...nodes.values()]
    .map((node) => ({
      ...node,
      dependencies: node.dependencies.sort(),
      dependents: node.dependents.sort(),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  edges.sort(
    (a, b) =>
      a.source.localeCompare(b.source) ||
      a.target.localeCompare(b.target) ||
      a.kind.localeCompare(b.kind)
  );

  return { nodes: sortedNodes, edges };
}