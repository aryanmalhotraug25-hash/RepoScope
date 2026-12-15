import * as vscode from 'vscode';
import { analyzeWorkspace } from './analyzeWorkspace';
import { buildDependencyGraph } from '../graph/graphBuilder';
import { detectCycles } from '../graph/cycleDetection';
import {
  calculateProjectMetrics,
  type ProjectMetrics,
} from '../metrics/projectMetrics';
import type { AnalyzedFile } from './analyzeWorkspace';
import type { DependencyGraph } from '../graph/types';

export interface AnalysisResult {
  workspaceName: string;
  files: AnalyzedFile[];
  graph: DependencyGraph;
  cycles: string[][];
  summary: ProjectMetrics;
}

export async function createAnalysisResult(): Promise<AnalysisResult> {
  const workspaceAnalysis = await analyzeWorkspace();
  const graph = buildDependencyGraph(workspaceAnalysis);
  const cycles = detectCycles(graph);
  const summary = calculateProjectMetrics(workspaceAnalysis, graph, cycles);
  const workspaceName =
    vscode.workspace.workspaceFolders?.map((folder) => folder.name).join(', ') ||
    'Workspace';

  return {
    workspaceName,
    files: workspaceAnalysis.files,
    graph,
    cycles,
    summary,
  };
}