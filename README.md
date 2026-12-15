# RepoScope

RepoScope is a Visual Studio Code extension for exploring JavaScript and TypeScript dependencies, circular imports, and change impact.

## Features

- **Dependency graph** showing local file relationships.
- **Change impact** showing the direct and transitive dependents of a selected file.
- **Circular import detection**, including self-loops.
- **Project metrics** for files by extension and directory, isolated files, and high-degree modules.
- **File filters** for search, extension, and top-level directory.
- **Automatic refresh** when supported source files change while the dashboard is open.

RepoScope analyzes files in the local VS Code workspace. It does not send source code to a remote analysis service.

## Install and open

To use the packaged extension:

1. In VS Code, open the Extensions view.
2. Open the **More Actions** menu (`...`).
3. Select **Install from VSIX...** and choose the RepoScope `.vsix` file.
4. Open a JavaScript or TypeScript project folder.
5. Open the Command Palette with **Ctrl+Shift+P**.
6. Run **RepoScope: Open Dashboard**.

You can also run **RepoScope: Analyze Workspace** to analyze the workspace and see a detailed report in the RepoScope output channel.

## Using the dashboard

- Select a file in the file list to inspect its relationships.
- Use the search box and filters to narrow the file list.
- Scroll over the dependency map to pan it. Use the map controls to zoom.
- Use **Open in Editor** to open the selected file in VS Code.
- Use **Refresh** to request a new analysis.

While the dashboard is open, changes to supported source files trigger a debounced re-analysis.

## Understanding the graph

Graph edges follow the direction **imported file → importer**.

For example, if `index.js` imports `src/helper.ts`, the graph shows:

```text
src/helper.ts → index.js
```

The selected file’s impact is reported as:

- **Direct dependents:** files that import it directly.
- **Transitive dependents:** files affected through one or more intermediate importers.

A **high-degree module** is ranked by its direct dependencies plus its direct dependents. This measures graph connectivity; it is not a code-quality score.

## Supported files and imports

RepoScope scans these file extensions:

- `.js`
- `.jsx`
- `.ts`
- `.tsx`

It recognizes static imports, re-exports, and CommonJS `require` calls. Relative imports can resolve to files with supported extensions and to common `index` files.

Current limitations:

- Dynamic `import()` calls are not included in dependency extraction.
- Bare package imports such as `react` are classified as external, not as local graph edges.
- Common aliases such as `@/`, `~/`, and `#` are reported as unsupported; project alias configuration is not currently applied.
- RepoScope performs static analysis. It does not execute code or infer dependencies created dynamically at runtime.

## Development

The extension and the webview dashboard are built separately.

### Compile the extension

From the extension project root:

```powershell
npm run compile
```

### Run unit tests

From the extension project root:

```powershell
npm run test:unit
```

### Run all tests and checks

From the extension project root:

```powershell
npm test
```

The `npm test` script runs the compile, lint, unit tests, and VS Code extension tests.

### Build the webview dashboard

From the `webview-ui` directory:

```powershell
npm run build
npx vite build --config .\vite.config.ts
```

### Package the extension

After building the webview assets, return to the extension project root and run:

```powershell
npx @vscode/vsce package
```

This creates a `.vsix` package in the project root.