import {
  ArrowRight,
  Braces,
  BringToFront,
  Check,
  Database,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  LockKeyhole,
  Network,
  ScrollText,
  ServerOff,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import styles from './connections.module.css';

const sourceInputs = [
  { label: 'CSV', icon: FileSpreadsheet },
  { label: 'TSV', icon: FileSpreadsheet },
  { label: 'XLSX', icon: FileSpreadsheet },
  { label: 'JSON', icon: FileJson },
  { label: 'NDJSON', icon: FileJson },
  { label: 'Pasted representative JSON', icon: Braces },
] as const;

const destinationInputs = [
  { label: 'JSON Schema', icon: Braces },
  { label: 'Representative JSON', icon: FileJson },
  { label: 'Visual schema builder', icon: BringToFront },
] as const;

const unavailableConnections = [
  {
    name: 'OpenAPI & Postman',
    detail: 'Import is disclosed during contract acquisition, but no interactive parser is shipped.',
    icon: ScrollText,
  },
  {
    name: 'Databases',
    detail: 'No database credential, introspection, or hosted synchronization capability exists.',
    icon: Database,
  },
  {
    name: 'Business APIs',
    detail: 'No live application connector or background API synchronization is available.',
    icon: Network,
  },
] as const;

function CapabilityList({
  items,
}: {
  items: ReadonlyArray<{ label: string; icon: typeof FileJson }>;
}) {
  return (
    <ul className={styles.capabilityList}>
      {items.map(({ label, icon: Icon }) => (
        <li key={label}>
          <span aria-hidden="true"><Icon /></span>
          <span>{label}</span>
          <Check aria-label="Available" />
        </li>
      ))}
    </ul>
  );
}

export function ConnectionsPage() {
  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <p>Local capability boundary</p>
          <h1>Connections</h1>
          <span>
            Morphism reads contracts and representative files during Integration setup. It does
            not host a connector marketplace or imply access to systems you have not configured.
          </span>
        </div>
        <Button asChild>
          <Link href="/integrations/new">Start an Integration <ArrowRight aria-hidden="true" /></Link>
        </Button>
      </header>

      <section className={styles.trustNote} aria-label="Connection privacy model">
        <span aria-hidden="true"><ShieldCheck /></span>
        <div>
          <strong>Local-first by default</strong>
          <p>
            Source files, schema samples, compiler output, and deterministic runs remain local.
            External AI requests happen only after Privacy Preview through your verified BYOK
            provider.
          </p>
        </div>
      </section>

      <div className={styles.capabilityGrid}>
        <Card aria-labelledby="local-source-inputs">
          <CardHeader>
            <div className={styles.cardTitleRow}>
              <span aria-hidden="true"><FileSpreadsheet /></span>
              <Badge variant="success">Available</Badge>
            </div>
            <CardTitle id="local-source-inputs">Local source inputs</CardTitle>
            <CardDescription>
              Upload a supported file or paste a representative JSON value inside an Integration.
              Inputs use the existing profiling and privacy pipeline.
            </CardDescription>
          </CardHeader>
          <CardContent><CapabilityList items={sourceInputs} /></CardContent>
        </Card>

        <Card aria-labelledby="destination-contracts">
          <CardHeader>
            <div className={styles.cardTitleRow}>
              <span aria-hidden="true"><Braces /></span>
              <Badge variant="success">Available</Badge>
            </div>
            <CardTitle id="destination-contracts">Destination contracts</CardTitle>
            <CardDescription>
              Define the verified destination contract without granting Morphism access to a live
              destination system.
            </CardDescription>
          </CardHeader>
          <CardContent><CapabilityList items={destinationInputs} /></CardContent>
        </Card>

        <Card aria-labelledby="ai-provider" className={styles.providerCard}>
          <CardHeader>
            <div className={styles.cardTitleRow}>
              <span aria-hidden="true"><KeyRound /></span>
              <Badge variant="secondary">Required for building</Badge>
            </div>
            <CardTitle id="ai-provider">AI provider · BYOK</CardTitle>
            <CardDescription>
              Provider configuration powers intent interpretation and first-draft generation. It
              is not a source or destination business connection.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className={styles.providerBoundary}>
              <LockKeyhole aria-hidden="true" />
              <p>
                Provider credentials are write-only in the browser. Replacing a key requires the
                current provider revision to be verified again.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/settings?section=providers">Manage AI provider</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <section className={styles.unavailable} aria-labelledby="unavailable-connections">
        <header>
          <div>
            <p>Capability disclosure</p>
            <h2 id="unavailable-connections">No fabricated business connections</h2>
          </div>
          <ServerOff aria-hidden="true" />
        </header>
        <p>
          Business API and database connectors are not available in this build. These methods stay
          visible as honest constraints during Integration setup and never report a successful
          connection or live verification.
        </p>
        <div className={styles.unavailableGrid}>
          {unavailableConnections.map(({ name, detail, icon: Icon }) => (
            <article key={name}>
              <span aria-hidden="true"><Icon /></span>
              <div>
                <h3>{name}</h3>
                <p>{detail}</p>
                <Badge variant="outline">Not available in this build</Badge>
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
