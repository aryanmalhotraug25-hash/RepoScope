import type { WorkspaceAnalysis } from '../analyzer/analyzeWorkspace';
import type { DependencyGraph } from '../graph/types';

export interface HighDegreeModule {
  id: string;
  dependencyCount: number;
  dependentCount: number;
  totalDegree: number;
}

export interface ProjectMetrics {
  fileCount: number;
  /** Unique graph edges; duplicate import declarations do not add extra edges. */
  edgeCount: number;
  /** Files with no dependencies and no dependents. */
  isolatedFileCount: number;
  /** Number of circular dependency groups, including self-loops. */
  cycleCount: number;
  filesByExtension: Record<string, number>;
  /** Counts grouped by the first folder in each workspace-relative path. */
  filesByDirectory: Record<string, number>;
  /** Top five modules ranked by direct dependencies plus direct dependents. */
  highDegreeModules: HighDegreeModule[];
  /** Import declarations, so duplicate declarations are counted here. */
  resolvedImportCount: number;
  externalImportCount: number;
  unresolvedImportCount: number;
  unsupportedAliasCount: number;
  unreadableFileCount: number;
}

export function calculateProjectMetrics(
  analysis: WorkspaceAnalysis,
  graph: DependencyGraph,
  cycles: string[][]
): ProjectMetrics {
  const extensionCounts: Record<string, number> = {};
  const directoryCounts: Record<string, number> = {};

  for (const file of analysis.files) {
    extensionCounts[file.extension] =
      (extensionCounts[file.extension] ?? 0) + 1;

    const directory = file.id.includes('/')
      ? file.id.split('/')[0]
      : '(root)';

    directoryCounts[directory] = (directoryCounts[directory] ?? 0) + 1;
  }

  const highDegreeModules: HighDegreeModule[] = graph.nodes
    .map((node) => {
      const dependencyCount = node.dependencies.length;
      const dependentCount = node.dependents.length;

      return {
        id: node.id,
        dependencyCount,
        dependentCount,
        totalDegree: dependencyCount + dependentCount,
      };
    })
    .filter((module) => module.totalDegree > 0)
    .sort(
      (a, b) =>
        b.totalDegree - a.totalDegree || a.id.localeCompare(b.id)
    )
    .slice(0, 5);

  return {
    fileCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    isolatedFileCount: graph.nodes.filter(
      (node) => node.dependencies.length === 0 && node.dependents.length === 0
    ).length,
    cycleCount: cycles.length,
    filesByExtension: Object.fromEntries(
      Object.entries(extensionCounts).sort(([a], [b]) => a.localeCompare(b))
    ),
    filesByDirectory: Object.fromEntries(
      Object.entries(directoryCounts).sort(([a], [b]) => a.localeCompare(b))
    ),
    highDegreeModules,
    resolvedImportCount: analysis.summary.resolvedLocalDependencyCount,
    externalImportCount: analysis.summary.externalDependencyCount,
    unresolvedImportCount: analysis.summary.unresolvedDependencyCount,
    unsupportedAliasCount: analysis.summary.unsupportedAliasCount,
    unreadableFileCount: analysis.summary.unreadableFileCount,
  };
}