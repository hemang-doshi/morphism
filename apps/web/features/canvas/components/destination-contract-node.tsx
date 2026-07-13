'use client';

import { FileOutput } from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import type { CanvasNodeData } from '../model/build-canvas-model';
import styles from './canvas.module.css';

type DestinationContractNodeType = Node<CanvasNodeData, 'destinationContract'>;

export function DestinationContractNode({ data }: NodeProps<DestinationContractNodeType>) {
  return (
    <article className={styles.contractNode} data-kind="destination">
      <Handle
        aria-hidden="true"
        className={styles.nodeHandle}
        isConnectable={false}
        position={Position.Left}
        type="target"
      />
      <header>
        <FileOutput aria-hidden="true" />
        <span>Destination contract</span>
      </header>
      <strong>{data.label}</strong>
      <small>{data.subtitle}</small>
    </article>
  );
}
