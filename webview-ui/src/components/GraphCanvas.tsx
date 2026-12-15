import { useMemo } from 'react';
import dagre from '@dagrejs/dagre';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

type FileRecord = {
  id: string;
  extension: string;
  dependencies: string[];
  dependents: string[];
};

type EdgeRecord = {
  source: string;
  target: string;
  kind: string;
};

type FileNodeData = {
  file: FileRecord;
  inCycle: boolean;
};

type FileFlowNode = Node<FileNodeData, 'fileNode'>;

type GraphCanvasProps = {
  files: FileRecord[];
  edges: EdgeRecord[];
  cycleFileIds: Set<string>;
  selectedFileId?: string;
  onSelectFile: (fileId: string) => void;
};

const NODE_WIDTH = 230;
const NODE_HEIGHT = 82;

function FileNodeCard({ data, selected }: NodeProps<FileFlowNode>) {
  const { file, inCycle } = data;

  return (
    <div
      className={`graph-file-node ${inCycle ? 'in-cycle' : ''} ${
        selected ? 'is-selected' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <span className={`graph-file-icon ${file.extension.slice(1)}`}>
        {file.extension.slice(1).toUpperCase()}
      </span>
      <span className="graph-file-name" title={file.id}>
        {file.id}
      </span>
      {inCycle && <span className="graph-cycle-dot" title="In a cycle" />}
      <small>
        {file.dependencies.length} dependencies · {file.dependents.length} dependents
      </small>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { fileNode: FileNodeCard };

export default function GraphCanvas({
  files,
  edges,
  cycleFileIds,
  selectedFileId,
  onSelectFile,
}: GraphCanvasProps) {
  const nodes = useMemo<FileFlowNode[]>(() => {
    const layout = new dagre.graphlib.Graph();
    layout.setDefaultEdgeLabel(() => ({}));
    layout.setGraph({
      rankdir: 'TB',
      nodesep: 38,
      ranksep: 68,
      edgesep: 22,
      marginx: 28,
      marginy: 28,
    });

    for (const file of files) {
      layout.setNode(file.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
    }

    for (const edge of edges) {
      layout.setEdge(edge.source, edge.target);
    }

    dagre.layout(layout);

    return files.map((file) => {
      const position = layout.node(file.id);

      return {
        id: file.id,
        type: 'fileNode',
        position: {
          x: position.x - NODE_WIDTH / 2,
          y: position.y - NODE_HEIGHT / 2,
        },
        selected: file.id === selectedFileId,
        data: { file, inCycle: cycleFileIds.has(file.id) },
      };
    });
  }, [files, edges, cycleFileIds, selectedFileId]);

  const flowEdges = useMemo<Edge[]>(
    () =>
      edges.map((edge) => {
        const cycleEdge =
          cycleFileIds.has(edge.source) && cycleFileIds.has(edge.target);
        const color = cycleEdge ? '#f0a16a' : '#57cdbb';

        return {
          id: `${edge.source}->${edge.target}:${edge.kind}`,
          source: edge.source,
          target: edge.target,
          type: 'smoothstep',
          markerEnd: { type: MarkerType.ArrowClosed, color },
          style: { stroke: color, strokeWidth: 2 },
        };
      }),
    [edges, cycleFileIds]
  );

  return (
    <div className="graph-canvas">
      <ReactFlow
        style={{ width: '100%', height: '100%' }}
        nodes={nodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => onSelectFile(node.id)}
        fitView
        fitViewOptions={{ padding: 0.12 }}
        minZoom={0.3}
        maxZoom={1.6}
        panOnDrag
        panOnScroll
        panOnScrollSpeed={0.7}
        zoomOnScroll={false}
        nodesConnectable={false}
      >
        <Background color="#2a3945" gap={20} size={1} />
        <Controls />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) =>
            cycleFileIds.has(node.id) ? '#e99762' : '#4f9d90'
          }
        />
      </ReactFlow>
    </div>
  );
}