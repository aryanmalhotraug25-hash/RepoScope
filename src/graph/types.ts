import type { DependencyKind } from '../analyzer/dependencyExtractor';

export interface FileNode {
  id: string;
  label: string;
  extension: string;
  /** Files this importer directly imports. */
  dependencies: string[];
  /** Files that import this file. */
  dependents: string[];
}

export interface DependencyEdge {
  /** Imported module (the dependency). */
  source: string;
  /** Importing module (the dependent). */
  target: string;
  kind: DependencyKind;
}

export interface DependencyGraph {
  nodes: FileNode[];
  edges: DependencyEdge[];
}