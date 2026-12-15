import * as ts from 'typescript';

export type DependencyKind =
  | 'static-import'
  | 'require'
  | 're-export';

export interface ExtractedDependency {
  specifier: string;
  kind: DependencyKind;
  line: number;
  column: number;
}

function getScriptKind(fileName: string): ts.ScriptKind {
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith('.tsx')) {
    return ts.ScriptKind.TSX;
  }
  if (lowerName.endsWith('.jsx')) {
    return ts.ScriptKind.JSX;
  }
  if (lowerName.endsWith('.js')) {
    return ts.ScriptKind.JS;
  }

  return ts.ScriptKind.TS;
}

export function extractDependencies(
  sourceText: string,
  fileName = 'file.ts'
): ExtractedDependency[] {
  const sourceFile = ts.createSourceFile(
    fileName,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    getScriptKind(fileName)
  );

  const dependencies: ExtractedDependency[] = [];

  function add(
    specifier: string,
    kind: DependencyKind,
    node: ts.Node
  ): void {
    const position = sourceFile.getLineAndCharacterOfPosition(
      node.getStart(sourceFile)
    );

    dependencies.push({
      specifier,
      kind,
      line: position.line + 1,
      column: position.character + 1,
    });
  }

  function visit(node: ts.Node): void {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      add(node.moduleSpecifier.text, 'static-import', node.moduleSpecifier);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      add(node.moduleSpecifier.text, 're-export', node.moduleSpecifier);
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'require' &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      add(node.arguments[0].text, 'require', node.arguments[0]);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return dependencies;
}