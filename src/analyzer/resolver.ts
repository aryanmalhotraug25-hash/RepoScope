import * as path from 'node:path';

export type Resolution =
  | { status: 'resolved'; target: string }
  | { status: 'external'; specifier: string }
  | { status: 'unsupported-alias'; specifier: string }
  | { status: 'unresolved'; specifier: string };

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];

export function resolveImport(
  importerId: string,
  specifier: string,
  workspaceFiles: ReadonlySet<string>
): Resolution {
  // Handle common alias styles explicitly; path aliases are not configured yet.
  if (
    specifier.startsWith('@/') ||
    specifier.startsWith('~/') ||
    specifier.startsWith('#')
  ) {
    return { status: 'unsupported-alias', specifier };
  }

  // Bare specifiers such as "react" are packages/built-ins, not relative files.
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    return { status: 'external', specifier };
  }

  const basePath = path.posix.normalize(
    path.posix.join(path.posix.dirname(importerId), specifier)
  );

  // Do not let a relative import escape above the workspace root.
  if (
    basePath === '..' ||
    basePath.startsWith('../') ||
    path.posix.isAbsolute(basePath)
  ) {
    return { status: 'unresolved', specifier };
  }

  const candidates = [basePath];

  if (!path.posix.extname(basePath)) {
    candidates.push(...SOURCE_EXTENSIONS.map((ext) => `${basePath}${ext}`));
    candidates.push(
      ...SOURCE_EXTENSIONS.map((ext) => `${basePath}/index${ext}`)
    );
  }

  const target = candidates.find((candidate) => workspaceFiles.has(candidate));

  return target
    ? { status: 'resolved', target }
    : { status: 'unresolved', specifier };
}