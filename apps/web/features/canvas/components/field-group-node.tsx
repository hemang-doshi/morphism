'use client';

import { Brackets } from 'lucide-react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import type { CanvasNodeData } from '../model/build-canvas-model';
import styles from './canvas.module.css';

type FieldGroupNodeType = Node<CanvasNodeData, 'fieldGroup'>;

export function FieldGroupNode({ data }: NodeProps<FieldGroupNodeType>) {
  const source = data.kind === 'source-group';
  return (
    <article className={styles.fieldGroupNode} data-kind={data.kind}>
      {!source ? (
        <Handle
          aria-hidden="true"
          className={styles.nodeHandle}
          isConnectable={false}
          position={Position.Left}
          type="target"
        />
      ) : null}
      <header>
        <Brackets aria-hidden="true" />
        <span>{data.label}</span>
        <small>{data.subtitle}</small>
      </header>
      <ul>
        {data.fields.slice(0, 5).map((field) => <li key={field}><code>{field}</code></li>)}
      </ul>
      {data.fields.length > 5 ? <p>+{data.fields.length - 5} grouped fields</p> : null}
      {source ? (
        <Handle
          aria-hidden="true"
          className={styles.nodeHandle}
          isConnectable={false}
          position={Position.Right}
          type="source"
        />
      ) : null}
    </article>
  );
}
