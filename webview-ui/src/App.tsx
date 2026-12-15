import { useEffect, useMemo, useState } from 'react';
import GraphCanvas from './components/GraphCanvas';
import './App.css';
import repoScopeIcon from './assets/icon.png';

type FileRecord = {
  id: string;
  label?: string;
  extension: string;
  dependencies: string[];
  dependents: string[];
};

type EdgeRecord = {
  source: string;
  target: string;
  kind: 'static-import' | 'require' | 're-export';
};

type HighDegreeModule = {
  id: string;
  dependencyCount: number;
  dependentCount: number;
  totalDegree: number;
};

type ProjectSummary = {
  fileCount: number;
  edgeCount: number;
  isolatedFileCount: number;
  cycleCount: number;
  filesByExtension: Record<string, number>;
  filesByDirectory: Record<string, number>;
  highDegreeModules: HighDegreeModule[];
  resolvedImportCount: number;
  externalImportCount: number;
  unresolvedImportCount: number;
  unsupportedAliasCount: number;
  unreadableFileCount: number;
};

type AnalysisPayload = {
  workspaceName: string;
  graph: {
    nodes: FileRecord[];
    edges: EdgeRecord[];
  };
  cycles: string[][];
  summary: ProjectSummary;
};

type OutgoingMessage =
  | { type: 'ready' }
  | { type: 'refresh' }
  | { type: 'select-file'; fileId: string };

type VsCodeApi = {
  postMessage(message: OutgoingMessage): void;
};

declare global {
  interface Window {
    acquireVsCodeApi?: () => VsCodeApi;
  }
}

const vscodeApi = window.acquireVsCodeApi?.();

const SAMPLE_FILES: FileRecord[] = [
  {
    id: 'index.js',
    extension: '.js',
    dependencies: ['src/helper.ts', 'src/legacy.jsx'],
    dependents: [],
  },
  {
    id: 'src/component.tsx',
    extension: '.tsx',
    dependencies: [],
    dependents: ['src/helper.ts'],
  },
  {
    id: 'src/cycle-a.ts',
    extension: '.ts',
    dependencies: ['src/cycle-b.ts'],
    dependents: ['src/cycle-c.ts'],
  },
  {
    id: 'src/cycle-b.ts',
    extension: '.ts',
    dependencies: ['src/cycle-c.ts'],
    dependents: ['src/cycle-a.ts'],
  },
  {
    id: 'src/cycle-c.ts',
    extension: '.ts',
    dependencies: ['src/cycle-a.ts'],
    dependents: ['src/cycle-b.ts'],
  },
  {
    id: 'src/helper.ts',
    extension: '.ts',
    dependencies: ['src/component.tsx'],
    dependents: ['index.js'],
  },
  {
    id: 'src/legacy.jsx',
    extension: '.jsx',
    dependencies: [],
    dependents: ['index.js'],
  },
  {
    id: 'src/self.ts',
    extension: '.ts',
    dependencies: ['src/self.ts'],
    dependents: ['src/self.ts'],
  },
  {
    id: 'src/unused.ts',
    extension: '.ts',
    dependencies: [],
    dependents: [],
  },
];

const SAMPLE_EDGES: EdgeRecord[] = [
  {
    source: 'src/component.tsx',
    target: 'src/helper.ts',
    kind: 'static-import',
  },
  {
    source: 'src/cycle-a.ts',
    target: 'src/cycle-c.ts',
    kind: 'static-import',
  },
  {
    source: 'src/cycle-b.ts',
    target: 'src/cycle-a.ts',
    kind: 'static-import',
  },
  {
    source: 'src/cycle-c.ts',
    target: 'src/cycle-b.ts',
    kind: 'static-import',
  },
  {
    source: 'src/helper.ts',
    target: 'index.js',
    kind: 'static-import',
  },
  {
    source: 'src/legacy.jsx',
    target: 'index.js',
    kind: 'require',
  },
  {
    source: 'src/self.ts',
    target: 'src/self.ts',
    kind: 'static-import',
  },
];

const SAMPLE_CYCLES = [
  ['src/cycle-a.ts', 'src/cycle-b.ts', 'src/cycle-c.ts'],
  ['src/self.ts'],
];

const SAMPLE_SUMMARY: ProjectSummary = {
  fileCount: 9,
  edgeCount: 7,
  isolatedFileCount: 1,
  cycleCount: 2,
  filesByExtension: {
    '.js': 1,
    '.jsx': 1,
    '.ts': 6,
    '.tsx': 1,
  },
  filesByDirectory: {
    '(root)': 1,
    src: 8,
  },
  highDegreeModules: [
    {
      id: 'index.js',
      dependencyCount: 2,
      dependentCount: 0,
      totalDegree: 2,
    },
    {
      id: 'src/cycle-a.ts',
      dependencyCount: 1,
      dependentCount: 1,
      totalDegree: 2,
    },
    {
      id: 'src/cycle-b.ts',
      dependencyCount: 1,
      dependentCount: 1,
      totalDegree: 2,
    },
    {
      id: 'src/cycle-c.ts',
      dependencyCount: 1,
      dependentCount: 1,
      totalDegree: 2,
    },
    {
      id: 'src/helper.ts',
      dependencyCount: 1,
      dependentCount: 1,
      totalDegree: 2,
    },
  ],
  resolvedImportCount: 8,
  externalImportCount: 1,
  unresolvedImportCount: 1,
  unsupportedAliasCount: 0,
  unreadableFileCount: 0,
};

function getImpact(fileId: string, files: FileRecord[]) {
  const byId = new Map(files.map((file) => [file.id, file]));
  const direct = byId.get(fileId)?.dependents ?? [];
  const visited = new Set([fileId]);
  const queue = [...direct];
  const all = new Set<string>();

  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (visited.has(current)) continue;

    visited.add(current);
    all.add(current);

    for (const dependent of byId.get(current)?.dependents ?? []) {
      queue.push(dependent);
    }
  }

  return {
    direct,
    transitive: [...all].filter((id) => !direct.includes(id)).sort(),
  };
}

function folderOf(fileId: string): string {
  return fileId.includes('/') ? fileId.split('/')[0] : '(root)';
}

function App() {
  const [analysis, setAnalysis] = useState<AnalysisPayload | null>(null);
  const [activeView, setActiveView] = useState<
    'overview' | 'dependencies' | 'cycles'
  >('overview');
  const [query, setQuery] = useState('');
  const [extensionFilter, setExtensionFilter] = useState('all');
  const [folderFilter, setFolderFilter] = useState('all');
  const [selectedId, setSelectedId] = useState('src/component.tsx');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(vscodeApi));

  useEffect(() => {
    const receiveMessage = (event: MessageEvent<unknown>) => {
      if (typeof event.data !== 'object' || event.data === null) return;

      const message = event.data as {
        type?: unknown;
        payload?: unknown;
        message?: unknown;
      };

      if (
        message.type === 'analysis' &&
        typeof message.payload === 'object' &&
        message.payload !== null
      ) {
        const payload = message.payload as AnalysisPayload;
        if (!payload.graph || !Array.isArray(payload.graph.nodes)) return;

        setAnalysis(payload);
        setSelectedId((current) =>
          payload.graph.nodes.some((node) => node.id === current)
            ? current
            : payload.graph.nodes[0]?.id ?? ''
        );
        setError('');
        setLoading(false);
      } else if (
        message.type === 'error' &&
        typeof message.message === 'string'
      ) {
        setError(message.message);
        setLoading(false);
      }
    };

    window.addEventListener('message', receiveMessage);
    vscodeApi?.postMessage({ type: 'ready' });

    return () => window.removeEventListener('message', receiveMessage);
  }, []);

  const files = analysis?.graph.nodes ?? SAMPLE_FILES;
  const edges = analysis?.graph.edges ?? SAMPLE_EDGES;
  const cycles = analysis?.cycles ?? SAMPLE_CYCLES;
  const summary = analysis?.summary ?? SAMPLE_SUMMARY;
  const workspaceName =
    analysis?.workspaceName ?? (analysis ? 'Active workspace' : 'RepoScope-Test');

  const extensions = [...new Set(files.map((file) => file.extension))].sort();
  const folders = [...new Set(files.map((file) => folderOf(file.id)))].sort();

  const filteredFiles = useMemo(
    () =>
      files.filter((file) => {
        const matchesQuery = file.id
          .toLowerCase()
          .includes(query.toLowerCase());
        const matchesExtension =
          extensionFilter === 'all' || file.extension === extensionFilter;
        const matchesFolder =
          folderFilter === 'all' || folderOf(file.id) === folderFilter;

        return matchesQuery && matchesExtension && matchesFolder;
      }),
    [files, query, extensionFilter, folderFilter]
  );

  const visibleIds = useMemo(
    () => new Set(filteredFiles.map((file) => file.id)),
    [filteredFiles]
  );

  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)
      ),
    [edges, visibleIds]
  );

  const selectedFile = files.find((file) => file.id === selectedId) ?? files[0];
  const impact = selectedFile
    ? getImpact(selectedFile.id, files)
    : { direct: [], transitive: [] };
  const cycleFiles = new Set(cycles.flat());

  const pageInfo = {
    overview: [
      'Codebase overview',
      'Explore module relationships and change impact.',
    ],
    dependencies: [
      'Dependencies',
      'Browse the imported → importer relationships.',
    ],
    cycles: [
      'Circular imports',
      'Strongly connected dependency groups detected in the workspace.',
    ],
  }[activeView];

  function refreshAnalysis() {
    if (vscodeApi) {
      setLoading(true);
      setError('');
      vscodeApi.postMessage({ type: 'refresh' });
    } else {
      setQuery('');
      setExtensionFilter('all');
      setFolderFilter('all');
      setSelectedId(SAMPLE_FILES[0].id);
    }
  }

  function openSelectedFile() {
    if (selectedFile && vscodeApi) {
      vscodeApi.postMessage({
        type: 'select-file',
        fileId: selectedFile.id,
      });
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-logo" src={repoScopeIcon} alt="RepoScope" />
          <span>RepoScope</span>
        </div>

        <div className="workspace-card">
          <span className="eyebrow">WORKSPACE</span>
          <strong>{workspaceName}</strong>
          <span className="workspace-status">
            <i />
            {analysis ? 'Live analysis' : 'Sample analysis'}
          </span>
        </div>

        <nav className="side-nav" aria-label="Dashboard sections">
          <button
            type="button"
            className={`nav-item ${activeView === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveView('overview')}
          >
            <span>◫</span> Overview
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === 'dependencies' ? 'active' : ''}`}
            onClick={() => setActiveView('dependencies')}
          >
            <span>⌘</span> Dependencies
          </button>
          <button
            type="button"
            className={`nav-item ${activeView === 'cycles' ? 'active' : ''}`}
            onClick={() => setActiveView('cycles')}
          >
            <span>⟳</span> Circular imports <b>{summary.cycleCount}</b>
          </button>
        </nav>

        <div className="sidebar-footer">
          <span className="privacy-dot" />
          Analysis stays local
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <div>
            <div className="breadcrumb">
              WORKSPACE <span>/</span> {activeView.toUpperCase()}
            </div>
            <h1>{pageInfo[0]}</h1>
            <p>{pageInfo[1]}</p>
          </div>
          <div className="header-actions">
            <span className={`demo-badge ${analysis ? 'connected' : ''}`}>
              <span />
              {analysis ? 'Live analysis' : 'Demo data'}
            </span>
            <button
              type="button"
              className="refresh-button"
              onClick={refreshAnalysis}
            >
              {loading ? 'Scanning…' : '↻ Refresh'}
            </button>
          </div>
        </header>

        {error && <div className="error-banner">Analysis error: {error}</div>}
        {loading && <div className="loading-banner">Scanning workspace…</div>}

        {activeView === 'overview' && (
          <>
            <section className="stats-grid">
              <article className="stat-card">
                <span className="stat-label">SOURCE FILES</span>
                <strong>{summary.fileCount}</strong>
                <small>
                  Across {Object.keys(summary.filesByExtension).length} extensions
                </small>
              </article>
              <article className="stat-card">
                <span className="stat-label">DEPENDENCY EDGES</span>
                <strong>{summary.edgeCount}</strong>
                <small>Imported → importer</small>
              </article>
              <article className="stat-card warning-card">
                <span className="stat-label">CYCLE GROUPS</span>
                <strong>{summary.cycleCount}</strong>
                <small>Includes self-loops</small>
              </article>
              <article className="stat-card">
                <span className="stat-label">ISOLATED FILES</span>
                <strong>{summary.isolatedFileCount}</strong>
                <small>No imports or dependents</small>
              </article>
            </section>

            <section className="content-grid">
              <article className="panel file-panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Files{' '}
                      <span className="count-pill">
                        {filteredFiles.length}/{files.length}
                      </span>
                    </h2>
                    <p>Select a file to inspect its relationships.</p>
                  </div>
                </div>

                <label className="search-box">
                  <span>⌕</span>
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Filter files..."
                  />
                </label>

                <div className="filter-row">
                  <label className="filter-control">
                    <span>EXTENSION</span>
                    <select
                      value={extensionFilter}
                      onChange={(event) =>
                        setExtensionFilter(event.target.value)
                      }
                    >
                      <option value="all">All extensions</option>
                      {extensions.map((extension) => (
                        <option key={extension} value={extension}>
                          {extension}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="filter-control">
                    <span>TOP-LEVEL FOLDER</span>
                    <select
                      value={folderFilter}
                      onChange={(event) => setFolderFilter(event.target.value)}
                    >
                      <option value="all">All folders</option>
                      {folders.map((folder) => (
                        <option key={folder} value={folder}>
                          {folder}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="file-list">
                  {filteredFiles.map((file) => (
                    <button
                      type="button"
                      className={`file-row ${
                        selectedFile?.id === file.id ? 'selected' : ''
                      }`}
                      key={file.id}
                      onClick={() => setSelectedId(file.id)}
                    >
                      <span className={`file-icon ${file.extension.slice(1)}`}>
                        {file.extension.slice(1).toUpperCase()}
                      </span>
                      <span className="file-name">{file.id}</span>
                      {cycleFiles.has(file.id) && (
                        <span className="cycle-dot" title="In a cycle" />
                      )}
                      <span className="row-chevron">›</span>
                    </button>
                  ))}
                  {filteredFiles.length === 0 && (
                    <div className="empty-state">No matching files.</div>
                  )}
                </div>
              </article>

              <article className="panel graph-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Dependency flow</h2>
                    <p>
                      Imported → importer · Showing {filteredFiles.length} of{' '}
                      {files.length} files
                    </p>
                  </div>
                  <span className="live-tag">
                    <i /> STATIC
                  </span>
                </div>

                <GraphCanvas
                  files={filteredFiles}
                  edges={visibleEdges}
                  cycleFileIds={cycleFiles}
                  selectedFileId={selectedFile?.id}
                  onSelectFile={setSelectedId}
                />

                <div className="cycle-callout">
                  <span className="cycle-symbol">↻</span>
                  <div>
                    <strong>
                      {summary.cycleCount} circular groups detected
                    </strong>
                    <small>Open Circular imports to inspect the members.</small>
                  </div>
                </div>
              </article>

              <aside className="panel details-panel">
                {selectedFile ? (
                  <>
                    <div className="panel-heading">
                      <div>
                        <span className="eyebrow">SELECTED FILE</span>
                        <h2 className="selected-title">{selectedFile.id}</h2>
                      </div>
                    </div>

                    <div className="detail-section">
                      <span className="detail-label">DIRECT DEPENDENCIES</span>
                      {selectedFile.dependencies.length ? (
                        selectedFile.dependencies.map((item) => (
                          <div className="detail-file" key={item}>
                            <span>↓</span>
                            {item}
                          </div>
                        ))
                      ) : (
                        <p className="muted">No local imports</p>
                      )}
                    </div>

                    <div className="detail-section">
                      <span className="detail-label">DIRECT DEPENDENTS</span>
                      {selectedFile.dependents.length ? (
                        selectedFile.dependents.map((item) => (
                          <div className="detail-file" key={item}>
                            <span>↑</span>
                            {item}
                          </div>
                        ))
                      ) : (
                        <p className="muted">No files import this module</p>
                      )}
                    </div>

                    <div className="impact-card">
                      <span className="detail-label">CHANGE IMPACT</span>
                      <div className="impact-number">
                        {impact.direct.length + impact.transitive.length}
                      </div>
                      <p>potentially affected files</p>
                      <div className="impact-breakdown">
                        <span>
                          Direct <b>{impact.direct.length}</b>
                        </span>
                        <span>
                          Transitive <b>{impact.transitive.length}</b>
                        </span>
                      </div>
                      {[...impact.direct, ...impact.transitive].map((item) => (
                        <div className="impact-file" key={item}>
                          {item}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="open-file-button"
                      onClick={openSelectedFile}
                      disabled={!vscodeApi}
                    >
                      Open in Editor
                    </button>
                  </>
                ) : (
                  <p className="muted">No source files found in this workspace.</p>
                )}
              </aside>
            </section>

            <section className="metrics-grid">
              <article className="panel metric-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Files by directory</h2>
                    <p>Counts grouped by top-level workspace folder.</p>
                  </div>
                </div>
                <div className="metric-list">
                  {Object.entries(summary.filesByDirectory).map(
                    ([directory, count]) => (
                      <button
                        type="button"
                        className="directory-row"
                        key={directory}
                        onClick={() => setFolderFilter(directory)}
                      >
                        <span>{directory}</span>
                        <b>{count}</b>
                      </button>
                    )
                  )}
                </div>
              </article>

              <article className="panel metric-panel">
                <div className="panel-heading">
                  <div>
                    <h2>High-degree modules</h2>
                    <p>Top files by direct dependencies plus dependents.</p>
                  </div>
                </div>
                <div className="metric-list">
                  {summary.highDegreeModules.map((module) => (
                    <button
                      type="button"
                      className="module-row"
                      key={module.id}
                      onClick={() => {
                        setSelectedId(module.id);
                        setActiveView('overview');
                      }}
                    >
                      <span>
                        <code>{module.id}</code>
                        <small>
                          {module.dependencyCount} dependencies ·{' '}
                          {module.dependentCount} dependents
                        </small>
                      </span>
                      <b>{module.totalDegree}</b>
                    </button>
                  ))}
                </div>
              </article>
            </section>
          </>
        )}

        {activeView === 'dependencies' && (
          <section className="panel route-panel">
            <div className="panel-heading">
              <div>
                <h2>All local dependency edges</h2>
                <p>
                  Each row follows imported → importer. Select an edge to inspect
                  its importer.
                </p>
              </div>
              <span className="count-pill">{edges.length} edges</span>
            </div>

            <div className="edge-table">
              {edges.map((edge) => (
                <button
                  type="button"
                  className="edge-table-row"
                  key={`${edge.source}-${edge.target}-${edge.kind}`}
                  onClick={() => {
                    setSelectedId(edge.target);
                    setActiveView('overview');
                  }}
                >
                  <code>{edge.source}</code>
                  <span className="edge-arrow">→</span>
                  <code>{edge.target}</code>
                  <span className="kind-pill">{edge.kind}</span>
                </button>
              ))}
              {edges.length === 0 && (
                <div className="empty-state">No local dependencies found.</div>
              )}
            </div>
          </section>
        )}

        {activeView === 'cycles' && (
          <section className="panel route-panel">
            <div className="panel-heading">
              <div>
                <h2>Circular dependency groups</h2>
                <p>
                  Each group is a strongly connected component in the dependency
                  graph.
                </p>
              </div>
              <span className="count-pill">{cycles.length} groups</span>
            </div>

            <div className="cycle-groups">
              {cycles.map((group, index) => (
                <article className="cycle-group" key={`${group[0]}-${index}`}>
                  <div className="cycle-group-heading">
                    <strong>Group {index + 1}</strong>
                    <span>
                      {group.length === 1 ? 'SELF-LOOP' : `${group.length} FILES`}
                    </span>
                  </div>
                  <div className="cycle-members">
                    {group.map((id) => (
                      <button
                        type="button"
                        className="cycle-member"
                        key={id}
                        onClick={() => {
                          setSelectedId(id);
                          setActiveView('overview');
                        }}
                      >
                        {id}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
              {cycles.length === 0 && (
                <div className="empty-state">
                  No circular dependencies detected.
                </div>
              )}
            </div>
          </section>
        )}

        <footer className="page-footer">
          <span>RepoScope v0.1 · Static analysis is an approximation.</span>
          <span>
            {analysis
              ? 'Live workspace analysis · Source stays in VS Code'
              : 'Sample data · Local analysis only'}
          </span>
        </footer>
      </main>
    </div>
  );
}

export default App;