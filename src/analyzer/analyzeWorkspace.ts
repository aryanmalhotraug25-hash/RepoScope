import * as vscode from 'vscode';
import { extractDependencies } from './dependencyExtractor';
import { resolveImport, type Resolution } from './resolver';
import { scanWorkspace } from './scanner';

export interface AnalyzedDependency {
  specifier: string;
  kind: 'static-import' | 'require' | 're-export';
  line: number;
  column: number;
  resolution: Resolution;
}

export interface AnalyzedFile {
  id: string;
  extension: string;
  dependencies: AnalyzedDependency[];
  error?: string;
}

export interface WorkspaceAnalysis {
  files: AnalyzedFile[];
  summary: {
    fileCount: number;
    resolvedLocalDependencyCount: number;
    externalDependencyCount: number;
    unresolvedDependencyCount: number;
    unsupportedAliasCount: number;
    unreadableFileCount: number;
  };
}

export async function analyzeWorkspace(): Promise<WorkspaceAnalysis> {
  const scannedFiles = await scanWorkspace();
  const knownFileIds = new Set(scannedFiles.map((file) => file.id));
  const files: AnalyzedFile[] = [];

  for (const file of scannedFiles) {
    try {
      const bytes = await vscode.workspace.fs.readFile(file.uri);
      const sourceText = new TextDecoder('utf-8').decode(bytes);
      const dependencies = extractDependencies(sourceText, file.id).map(
        (dependency) => ({
          ...dependency,
          resolution: resolveImport(
            file.id,
            dependency.specifier,
            knownFileIds
          ),
        })
      );

      files.push({
        id: file.id,
        extension: file.extension,
        dependencies,
      });
    } catch (error) {
      files.push({
        id: file.id,
        extension: file.extension,
        dependencies: [],
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const allDependencies = files.flatMap((file) => file.dependencies);

  return {
    files,
    summary: {
      fileCount: files.length,
      resolvedLocalDependencyCount: allDependencies.filter(
        (dependency) => dependency.resolution.status === 'resolved'
      ).length,
      externalDependencyCount: allDependencies.filter(
        (dependency) => dependency.resolution.status === 'external'
      ).length,
      unresolvedDependencyCount: allDependencies.filter(
        (dependency) => dependency.resolution.status === 'unresolved'
      ).length,
      unsupportedAliasCount: allDependencies.filter(
        (dependency) => dependency.resolution.status === 'unsupported-alias'
      ).length,
      unreadableFileCount: files.filter((file) => file.error !== undefined)
        .length,
    },
  };
}