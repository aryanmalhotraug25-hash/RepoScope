import * as vscode from 'vscode';
import { createAnalysisResult } from './analyzer/analysisResult';
import { analyzeImpact } from './graph/impactAnalysis';
import { openRepoScopeDashboard } from './webview/provider';

const output = vscode.window.createOutputChannel('RepoScope');

export function activate(context: vscode.ExtensionContext): void {

  context.subscriptions.push(output);

  const openDashboardCommand = vscode.commands.registerCommand(
    'reposcope.openDashboard',
    () => openRepoScopeDashboard(context)
  );

  const analyzeCommand = vscode.commands.registerCommand(
    'reposcope.analyzeWorkspace',
    async () => {
      if (!vscode.workspace.workspaceFolders?.length) {
        await vscode.window.showWarningMessage(
          'RepoScope: Open a folder or workspace before starting an analysis.'
        );
        return;
      }

      try {
        const result = await createAnalysisResult();
        const { files, graph, cycles, summary } = result;

        output.clear();
        output.appendLine('RepoScope analysis');
        output.appendLine('==================');
        output.appendLine(
          `Summary: ${summary.fileCount} files, ${summary.edgeCount} unique edges, ` +
            `${summary.isolatedFileCount} isolated, ${summary.cycleCount} cycle groups`
        );

        const extensionSummary = Object.entries(summary.filesByExtension)
          .map(([extension, count]) => `${extension}: ${count}`)
          .join(', ');
        output.appendLine(`By extension: ${extensionSummary || '(none)'}`);
        output.appendLine(
          `Imports: ${summary.resolvedImportCount} local, ` +
            `${summary.externalImportCount} external, ` +
            `${summary.unresolvedImportCount} unresolved, ` +
            `${summary.unsupportedAliasCount} unsupported aliases`
        );
        output.appendLine(`Unreadable files: ${summary.unreadableFileCount}`);

        for (const file of files) {
          output.appendLine(`\n${file.id} (${file.extension})`);

          if (file.error) {
            output.appendLine(`  ERROR: ${file.error}`);
            continue;
          }

          for (const dependency of file.dependencies) {
            const resolution =
              dependency.resolution.status === 'resolved'
                ? `resolved dependency: ${dependency.resolution.target}`
                : dependency.resolution.status;

            output.appendLine(
              `  ${dependency.kind}: ${dependency.specifier} ` +
                `[${resolution}] (${dependency.line}:${dependency.column})`
            );
          }
        }

        output.appendLine('\nEdges (imported → importer):');
        for (const edge of graph.edges) {
          output.appendLine(`  ${edge.source} → ${edge.target} [${edge.kind}]`);
        }

        output.appendLine(
          `\nCircular dependency groups: ${summary.cycleCount}`
        );
        if (cycles.length === 0) {
          output.appendLine('  None');
        }
        cycles.forEach((cycle, index) => {
          const description =
            cycle.length === 1
              ? `${cycle[0]} (self-loop)`
              : cycle.join(', ');
          output.appendLine(`  Group ${index + 1}: ${description}`);
        });

        const selected = await vscode.window.showQuickPick(
          graph.nodes.map((node) => ({
            label: node.id,
            description:
              `${node.dependencies.length} direct dependencies · ` +
              `${node.dependents.length} direct dependents`,
            id: node.id,
          })),
          { placeHolder: 'Choose a file to see what depends on it' }
        );

        if (selected) {
          const impact = analyzeImpact(graph, selected.id);
          output.appendLine(`\nChange impact for ${selected.id}`);
          output.appendLine(
            `Direct dependents: ${impact.directDependents.join(', ') || '(none)'}`
          );
          output.appendLine(
            `Transitive dependents: ${impact.transitiveDependents.join(', ') || '(none)'}`
          );
        }

        output.show(true);

        await vscode.window.showInformationMessage(
          `RepoScope: ${summary.fileCount} files, ${summary.edgeCount} edges, ` +
            `${summary.cycleCount} cycle groups.`
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await vscode.window.showErrorMessage(
          `RepoScope analysis failed: ${message}`
        );
      }
    }
  );

  context.subscriptions.push(openDashboardCommand, analyzeCommand);
}

export function deactivate(): void {
  // The output channel is disposed with the extension context.
}