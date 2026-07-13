'use client';

import { Braces } from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import type { CanvasNodeData } from '../model/build-canvas-model';
import styles from './canvas.module.css';

type CompilerNodeType = Node<CanvasNodeData, 'compiler'>;

export function CompilerNode({ data }: NodeProps<CompilerNodeType>) {
  return (
    <article className={styles.compilerNode}>
      <Handle
        aria-hidden="true"
        className={styles.nodeHandle}
        id="source-input"
        isConnectable={false}
        position={Position.Left}
        type="target"
      />
      <header>
        <Braces aria-hidden="true" />
        <span>{data.label}</span>
      </header>
      <strong>{data.subtitle}</strong>
      <ul aria-hidden="true">
        {data.fields.map((field) => <li key={field}>{field}</li>)}
      </ul>
      <Handle
        aria-hidden="true"
        className={styles.nodeHandle}
        id="destination-output"
        isConnectable={false}
        position={Position.Right}
        type="source"
      />
    </article>
  );
}
