'use client';

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';

import type { CanvasEdgeData } from '../model/build-canvas-model';
import styles from './canvas.module.css';

type MappingEdgeType = Edge<CanvasEdgeData, 'mapping'>;

export function MappingEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
  selected,
}: EdgeProps<MappingEdgeType>) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });
  const status = data?.status ?? 'verified';
  return (
    <>
      <BaseEdge
        className={styles.mappingEdge}
        data-selected={selected || undefined}
        data-status={status}
        id={id}
        {...(markerEnd ? { markerEnd } : {})}
        path={path}
      />
      {(status === 'open' || status === 'failing') && data ? (
        <EdgeLabelRenderer>
          <span
            aria-hidden="true"
            className={styles.edgeLabel}
            data-status={status}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {data.label}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
