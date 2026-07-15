'use client';

import '@xyflow/react/dist/style.css';

import { useEffect, useMemo, useRef } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';

import { usePreferences } from '@/features/preferences/preferences-provider';

import type { CanvasEdgeData, CanvasModel, CanvasNodeData } from '../model/build-canvas-model';
import { CompilerNode } from './compiler-node';
import { DestinationContractNode } from './destination-contract-node';
import { FieldGroupNode } from './field-group-node';
import { MappingEdge } from './mapping-edge';
import { SourceContractNode } from './source-contract-node';
import styles from './canvas.module.css';

const nodeTypes: NodeTypes = {
  sourceContract: SourceContractNode,
  destinationContract: DestinationContractNode,
  compiler: CompilerNode,
  fieldGroup: FieldGroupNode,
};

const edgeTypes: EdgeTypes = { mapping: MappingEdge };

function CanvasSurface({
  model,
  fitRequest,
  resetRequest,
  onSelectDecision,
}: {
  model: CanvasModel;
  fitRequest: number;
  resetRequest: number;
  onSelectDecision: (decisionId: string) => void;
}) {
  const instance = useReactFlow<Node<CanvasNodeData>, Edge<CanvasEdgeData>>();
  const { theme } = usePreferences();
  const firstFitRequest = useRef(fitRequest);
  const firstResetRequest = useRef(resetRequest);
  const nodes = useMemo(
    () => model.nodes.map((node) => ({ ...node })) as Node<CanvasNodeData>[],
    [model.nodes],
  );
  const edges = useMemo(
    () => model.edges.map((edge) => ({ ...edge })) as Edge<CanvasEdgeData>[],
    [model.edges],
  );

  useEffect(() => {
    if (fitRequest === firstFitRequest.current) return;
    firstFitRequest.current = fitRequest;
    void instance.fitView({ duration: 180, maxZoom: 1, padding: 0.16 });
  }, [fitRequest, instance]);

  useEffect(() => {
    if (resetRequest === firstResetRequest.current) return;
    firstResetRequest.current = resetRequest;
    void instance.fitView({ duration: 0, maxZoom: 1, padding: 0.16 });
  }, [instance, resetRequest]);

  return (
    <ReactFlow<Node<CanvasNodeData>, Edge<CanvasEdgeData>>
      ariaLabelConfig={{
        'node.a11yDescription.default':
          'Press Enter or Space to select this contract group, then use arrow keys to reposition it.',
        'node.a11yDescription.keyboardDisabled':
          'This contract group can be repositioned with pointer drag.',
        'edge.a11yDescription.default': 'Press Enter or Space to select this read-only transformation path.',
        'controls.ariaLabel': 'Canvas view controls',
        'controls.fitView.ariaLabel': 'Fit Integration to view',
      }}
      colorMode={theme}
      deleteKeyCode={null}
      disableKeyboardA11y={false}
      edges={edges}
      edgesFocusable
      edgeTypes={edgeTypes}
      elementsSelectable
      fitView
      fitViewOptions={{ maxZoom: 1, padding: 0.16 }}
      minZoom={0.25}
      maxZoom={1.5}
      nodes={nodes}
      nodesConnectable={false}
      nodesDraggable
      nodesFocusable
      nodeTypes={nodeTypes}
      onlyRenderVisibleElements
      onEdgeClick={(_, edge) => {
        const decisionId = edge.data?.decisionIds[0];
        if (decisionId) onSelectDecision(decisionId);
      }}
      onNodeClick={(_, node) => {
        const decisionId = node.data.decisionIds[0];
        if (decisionId && node.data.kind !== 'source' && node.data.kind !== 'destination') {
          onSelectDecision(decisionId);
        }
      }}
      onSelectionChange={({ edges: selectedEdges, nodes: selectedNodes }) => {
        const decisionId =
          selectedEdges[0]?.data?.decisionIds[0] ?? selectedNodes[0]?.data.decisionIds[0];
        if (decisionId) onSelectDecision(decisionId);
      }}
      panOnDrag
      selectionOnDrag={false}
      zoomOnDoubleClick={false}
    >
      <Background
        color="var(--border)"
        gap={24}
        size={1}
        variant={BackgroundVariant.Dots}
      />
      <Controls fitViewOptions={{ maxZoom: 1, padding: 0.16 }} showInteractive={false} />
      {nodes.length > 18 ? (
        <MiniMap
          ariaLabel="Integration canvas overview"
          maskColor="color-mix(in oklch, var(--background) 78%, transparent)"
          nodeColor="var(--primary)"
          pannable
          zoomable
        />
      ) : null}
    </ReactFlow>
  );
}

export function IntegrationCanvas({
  model,
  fitRequest,
  resetRequest,
  onSelectDecision,
}: {
  model: CanvasModel;
  fitRequest: number;
  resetRequest: number;
  onSelectDecision: (decisionId: string) => void;
}) {
  return (
    <div className={styles.flowSurface}>
      <ReactFlowProvider>
        <CanvasSurface
          fitRequest={fitRequest}
          model={model}
          onSelectDecision={onSelectDecision}
          resetRequest={resetRequest}
        />
      </ReactFlowProvider>
    </div>
  );
}
