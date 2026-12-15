import { describe, expect, it } from 'vitest';
import { resolveImport } from '../../src/analyzer/resolver';

describe('resolveImport', () => {
  it('resolves a relative import with an explicit extension', () => {
    const result = resolveImport(
      'src/index.ts',
      './helper.ts',
      new Set(['src/helper.ts'])
    );

    expect(result).toEqual({
      status: 'resolved',
      target: 'src/helper.ts',
    });
  });

  it('resolves an extensionless import to a source file', () => {
    const result = resolveImport(
      'src/index.ts',
      './helper',
      new Set(['src/helper.ts'])
    );

    expect(result).toEqual({
      status: 'resolved',
      target: 'src/helper.ts',
    });
  });

  it('resolves an extensionless import to an index file', () => {
    const result = resolveImport(
      'src/index.ts',
      './utils',
      new Set(['src/utils/index.ts'])
    );

    expect(result).toEqual({
      status: 'resolved',
      target: 'src/utils/index.ts',
    });
  });

  it('treats a bare package name as external', () => {
    const result = resolveImport('src/index.ts', 'react', new Set());

    expect(result).toEqual({
      status: 'external',
      specifier: 'react',
    });
  });

  it('marks configured-style aliases as unsupported', () => {
    const result = resolveImport(
      'src/index.ts',
      '@/shared',
      new Set(['src/shared.ts'])
    );

    expect(result).toEqual({
      status: 'unsupported-alias',
      specifier: '@/shared',
    });
  });

  it('reports a missing relative import as unresolved', () => {
    const result = resolveImport(
      'src/index.ts',
      './missing',
      new Set(['src/index.ts'])
    );

    expect(result).toEqual({
      status: 'unresolved',
      specifier: './missing',
    });
  });

  it('does not resolve an import that escapes above the workspace root', () => {
    const result = resolveImport(
      'src/index.ts',
      '../../../outside',
      new Set(['outside.ts'])
    );

    expect(result).toEqual({
      status: 'unresolved',
      specifier: '../../../outside',
    });
  });
});