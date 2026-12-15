import type { AnalysisResult } from '../analyzer/analysisResult';

export type ExtensionToWebviewMessage =
  | { type: 'analysis'; payload: AnalysisResult }
  | { type: 'error'; message: string };

export type WebviewToExtensionMessage =
  | { type: 'ready' }
  | { type: 'refresh' }
  | { type: 'select-file'; fileId: string };

export function isWebviewToExtensionMessage(
  value: unknown
): value is WebviewToExtensionMessage {
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return false;
  }

  const message = value as { type?: unknown; fileId?: unknown };

  if (message.type === 'ready' || message.type === 'refresh') {
    return true;
  }

  return message.type === 'select-file' && typeof message.fileId === 'string';
}