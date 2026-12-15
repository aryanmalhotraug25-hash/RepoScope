import * as path from 'node:path';
import * as vscode from 'vscode';

export interface ScannedFile {
  /** Normalized path relative to the workspace, for example "src/app.ts". */
  id: string;
  /** File extension, including the dot, for example ".ts". */
  extension: string;
  /** Internal VS Code handle used to read the file. */
  uri: vscode.Uri;
}

const SOURCE_FILES = '**/*.{js,jsx,ts,tsx}';
const IGNORED_FOLDERS =
  '**/{node_modules,.git,dist,build,coverage,out,.vscode-test,media/webview}/**';

export async function scanWorkspace(): Promise<ScannedFile[]> {
  const uris = await vscode.workspace.findFiles(
    SOURCE_FILES,
    IGNORED_FOLDERS
  );

  return uris
    .map((uri) => ({
      id: vscode.workspace.asRelativePath(uri).replace(/\\/g, '/'),
      extension: path.extname(uri.fsPath).toLowerCase(),
      uri,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}