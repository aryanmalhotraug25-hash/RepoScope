import { describe, expect, it } from 'vitest';
import { extractDependencies } from '../../src/analyzer/dependencyExtractor';

describe('extractDependencies', () => {
  it('extracts imports, require calls, and re-exports with their locations', () => {
    const source = [
      "import { helper } from './helper';",
      "const value = require('./legacy');",
      "export { thing } from './thing';",
    ].join('\n');

    expect(extractDependencies(source, 'src/index.ts')).toEqual([
      {
        specifier: './helper',
        kind: 'static-import',
        line: 1,
        column: 24,
      },
      {
        specifier: './legacy',
        kind: 'require',
        line: 2,
        column: 23,
      },
      {
        specifier: './thing',
        kind: 're-export',
        line: 3,
        column: 23,
      },
    ]);
  });

  it('extracts multiple dependencies in source order', () => {
    const source = [
      "import './first';",
      "import './second';",
    ].join('\n');

    const result = extractDependencies(source);

    expect(result.map(({ specifier }) => specifier)).toEqual([
      './first',
      './second',
    ]);
    expect(result.map(({ line }) => line)).toEqual([1, 2]);
  });

  it('ignores dynamic imports and require calls with non-string arguments', () => {
    const source = [
      "import('./dynamic');",
      'require(moduleName);',
    ].join('\n');

    expect(extractDependencies(source)).toEqual([]);
  });

  it('returns an empty array when the source has no dependencies', () => {
    expect(extractDependencies('const answer = 42;')).toEqual([]);
  });
});