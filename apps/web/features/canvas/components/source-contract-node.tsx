'use client';

import { FileInput } from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import type { CanvasNodeData } from '../model/build-canvas-model';
import styles from './canvas.module.css';

type SourceContractNodeType = Node<CanvasNodeData, 'sourceContract'>;

export function SourceContractNode({ data }: NodeProps<SourceContractNodeType>) {
  return (
    <article className={styles.contractNode} data-kind="source">
      <header>
        <FileInput aria-hidden="true" />
        <span>Source contract</span>
      </header>
      <strong>{data.label}</strong>
      <small>{data.subtitle}</small>
      <Handle
        aria-hidden="true"
        className={styles.nodeHandle}
        isConnectable={false}
        position={Position.Right}
        type="source"
      />
    </article>
  );
}
