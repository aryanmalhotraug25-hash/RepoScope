import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { createAnalysisResult } from '../analyzer/analysisResult';
import type { AnalysisResult } from '../analyzer/analysisResult';
import {
  isWebviewToExtensionMessage,
  type ExtensionToWebviewMessage,
} from './messageTypes';

interface ViteManifestEntry {
  file: string;
  css?: string[];
  isEntry?: boolean;
}

type ViteManifest = Record<string, ViteManifestEntry>;

const SOURCE_FILE_GLOB = '**/*.{js,jsx,ts,tsx}';

const IGNORED_PATH_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  'out',
  '.vscode-test',
]);

export async function openRepoScopeDashboard(
  context: vscode.ExtensionContext
): Promise<void> {
  if (!vscode.workspace.workspaceFolders?.length) {
    await vscode.window.showWarningMessage(
      'RepoScope: Open a folder or workspace before opening the dashboard.'
    );
    return;
  }

  const assetRoot = vscode.Uri.joinPath(
    context.extensionUri,
    'media',
    'webview'
  );

  const panel = vscode.window.createWebviewPanel(
    'reposcope.dashboard',
    'RepoScope',
    vscode.ViewColumn.One,
    {
      enableScripts: true,
      localResourceRoots: [assetRoot],
    }
  );

  context.subscriptions.push(panel);

  let latestAnalysis: AnalysisResult | undefined;
  let webviewReady = false;
  let analysisRunning = false;
  let rerunRequested = false;
  let panelDisposed = false;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;

  const sendAnalysis = async (): Promise<void> => {
    if (analysisRunning) {
      rerunRequested = true;
      return;
    }

    analysisRunning = true;

    try {
      do {
        rerunRequested = false;
        latestAnalysis = await createAnalysisResult();

        const message: ExtensionToWebviewMessage = {
          type: 'analysis',
          payload: latestAnalysis,
        };

        await panel.webview.postMessage(message);
      } while (rerunRequested && !panelDisposed);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      const errorMessage: ExtensionToWebviewMessage = {
        type: 'error',
        message,
      };

      await panel.webview.postMessage(errorMessage);
    } finally {
      analysisRunning = false;
    }
  };

  const messageDisposable = panel.webview.onDidReceiveMessage(
    async (value: unknown) => {
      if (!isWebviewToExtensionMessage(value)) {
        return;
      }

      if (value.type === 'ready') {
        webviewReady = true;
        await sendAnalysis();
        return;
      }

      if (value.type === 'refresh') {
        await sendAnalysis();
        return;
      }

      if (value.type === 'select-file') {
        const fileExists = latestAnalysis?.files.some(
          (file) => file.id === value.fileId
        );
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];

        if (!fileExists || !workspaceFolder) {
          return;
        }

        try {
          const fileUri = vscode.Uri.joinPath(
            workspaceFolder.uri,
            value.fileId
          );
          const document = await vscode.workspace.openTextDocument(fileUri);
          await vscode.window.showTextDocument(document, { preview: true });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          await vscode.window.showErrorMessage(
            `RepoScope could not open that file: ${message}`
          );
        }
      }
    }
  );

  const watcher = vscode.workspace.createFileSystemWatcher(SOURCE_FILE_GLOB);

  const scheduleRefresh = (uri: vscode.Uri): void => {
    if (!webviewReady || !isAnalyzableSource(uri)) {
      return;
    }

    if (refreshTimer) {
      clearTimeout(refreshTimer);
    }

    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      void sendAnalysis();
    }, 400);
  };

  const watcherDisposables = [
    watcher,
    watcher.onDidCreate(scheduleRefresh),
    watcher.onDidChange(scheduleRefresh),
    watcher.onDidDelete(scheduleRefresh),
  ];

  panel.onDidDispose(() => {
    panelDisposed = true;
    messageDisposable.dispose();

    if (refreshTimer) {
      clearTimeout(refreshTimer);
    }

    for (const disposable of watcherDisposables) {
      disposable.dispose();
    }
  });

  try {
    panel.webview.html = await getWebviewHtml(panel.webview, assetRoot);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);
    panel.dispose();
    await vscode.window.showErrorMessage(
      `RepoScope could not load the dashboard. Build webview-ui first. ${message}`
    );
  }
}

function isAnalyzableSource(uri: vscode.Uri): boolean {
  const relativePath = vscode.workspace
    .asRelativePath(uri)
    .replace(/\\/g, '/');
  const segments = relativePath.split('/');

  if (segments.some((segment) => IGNORED_PATH_SEGMENTS.has(segment))) {
    return false;
  }

  for (let index = 0; index < segments.length - 1; index++) {
    if (segments[index] === 'media' && segments[index + 1] === 'webview') {
      return false;
    }
  }

  return /\.(js|jsx|ts|tsx)$/i.test(relativePath);
}

async function getWebviewHtml(
  webview: vscode.Webview,
  assetRoot: vscode.Uri
): Promise<string> {
  const manifestUri = vscode.Uri.joinPath(
    assetRoot,
    '.vite',
    'manifest.json'
  );
  const manifestBytes = await vscode.workspace.fs.readFile(manifestUri);
  const manifest = JSON.parse(
    new TextDecoder('utf-8').decode(manifestBytes)
  ) as ViteManifest;

  const entry = manifest['index.html'];
  if (!entry) {
    throw new Error('Vite manifest has no index.html entry.');
  }

  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(assetRoot, entry.file)
  );

  const styleUris = (entry.css ?? []).map((file) =>
    webview.asWebviewUri(vscode.Uri.joinPath(assetRoot, file))
  );

  const nonce = randomBytes(16).toString('base64');
  const csp = [
    "default-src 'none'",
    `img-src ${webview.cspSource} data:`,
    `style-src ${webview.cspSource} 'unsafe-inline' 'nonce-${nonce}'`,
    `script-src 'nonce-${nonce}' ${webview.cspSource}`,
    `font-src ${webview.cspSource}`,
  ].join('; ');

  const styles = styleUris
    .map((uri) => `<link rel="stylesheet" href="${uri}">`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <title>RepoScope</title>
  ${styles}
</head>
<body>
  <div id="root"></div>
  <script type="module" nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}