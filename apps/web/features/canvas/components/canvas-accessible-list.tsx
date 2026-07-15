import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import type { CanvasAccessibleRow } from '../model/build-canvas-model';
import styles from './canvas.module.css';

const statusLabel = {
  verified: 'Verified',
  open: 'Open decision',
  failing: 'Failing path',
  ignored: 'Ignored',
} as const;

const statusVariant = {
  verified: 'success',
  open: 'warning',
  failing: 'destructive',
  ignored: 'secondary',
} as const;

function fieldList(fields: string[]) {
  return fields.length > 0 ? fields.join(', ') : 'No isolated field';
}

export function CanvasAccessibleList({
  integrationId,
  rows,
}: {
  integrationId: string;
  rows: CanvasAccessibleRow[];
}) {
  return (
    <section className={styles.accessibleList} aria-labelledby="relationship-list-heading">
      <header>
        <div>
          <p className={styles.eyebrow}>Semantic equivalent</p>
          <h2 id="relationship-list-heading">Source to destination relationships</h2>
        </div>
        <p>This table contains every relationship shown in the visual canvas.</p>
      </header>
      <p className={styles.scrollHint}>Scroll horizontally to inspect every relationship column.</p>
      <Table
        aria-label="Source to destination relationships"
        containerProps={{
          'aria-label': 'Scrollable source to destination relationships',
          role: 'region',
          tabIndex: 0,
        }}
      >
        <TableCaption>Source to destination relationships</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Source</TableHead>
            <TableHead scope="col">Transformation</TableHead>
            <TableHead scope="col">Destination</TableHead>
            <TableHead scope="col">State</TableHead>
            <TableHead scope="col">Decision</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length > 0 ? (
            rows.map((row) => (
              <TableRow key={row.decisionId}>
                <TableCell className={styles.fieldCell}>{fieldList(row.sourceFields)}</TableCell>
                <TableCell>{row.transform}</TableCell>
                <TableCell className={styles.fieldCell}>{fieldList(row.destinationFields)}</TableCell>
                <TableCell>
                  <Badge variant={statusVariant[row.status]}>{statusLabel[row.status]}</Badge>
                  {row.markers.length > 0 ? <small>{row.markers.join(' · ')}</small> : null}
                </TableCell>
                <TableCell>
                  <Link
                    href={`/integrations/${encodeURIComponent(integrationId)}/decisions?decision=${encodeURIComponent(row.decisionId)}`}
                  >
                    <span aria-hidden="true">{row.title}</span>
                    <span className="sr-only">Open {row.title} in Decisions</span>
                  </Link>
                </TableCell>
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={5}>
                No relationships match the current field search or canvas filter.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}
