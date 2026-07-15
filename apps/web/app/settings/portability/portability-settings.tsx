'use client';

import { Download, FileArchive, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';

import { API_URL, api, type Project } from '@/app/lib/api';
import { Button } from '@/components/ui/button';
import { SettingsSectionNav } from '@/features/settings/settings-section-nav';

import styles from '../settings-pages.module.css';

export type PortabilityClient = {
  listCollections: () => Promise<Project[]>;
  importBundle: (bundle: unknown) => Promise<{ projectId?: string }>;
  collectionExportUrl: (projectId: string) => string;
  supportBundleUrl: () => string;
};

const defaultClient: PortabilityClient = {
  listCollections: () => api<Project[]>('/api/v1/projects'),
  importBundle: (bundle) =>
    api('/api/v1/projects/import', { method: 'POST', body: JSON.stringify(bundle) }),
  collectionExportUrl: (projectId) =>
    `${API_URL}/api/v1/projects/${encodeURIComponent(projectId)}/export`,
  supportBundleUrl: () => `${API_URL}/api/v1/support-bundle`,
};

export function PortabilitySettings({
  client = defaultClient,
}: {
  client?: PortabilityClient;
}) {
  const [collections, setCollections] = useState<Project[]>([]);
  const [selectedCollection, setSelectedCollection] = useState('');
  const [bundleFile, setBundleFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    client
      .listCollections()
      .then((items) => {
        if (!active) return;
        setCollections(items);
        setSelectedCollection(items[0]?.id ?? '');
      })
      .catch((reason) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Collections are unavailable.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client]);

  async function importSelectedBundle() {
    if (!bundleFile) {
      setError('Choose a Morphism Collection bundle first.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const bundle = JSON.parse(await bundleFile.text()) as unknown;
      await client.importBundle(bundle);
      setBundleFile(null);
      setNotice('Bundle imported into the local workspace. Review its Integrations before use.');
      const items = await client.listCollections();
      setCollections(items);
      if (!items.some((item) => item.id === selectedCollection)) {
        setSelectedCollection(items[0]?.id ?? '');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The bundle could not be imported.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.page}>
      <SettingsSectionNav current="portability" />
      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <p className={styles.eyebrow}>Local workspace operations</p>
          <h1>Portability and support</h1>
          <p>
            Export a sanitized Collection bundle for transfer or capture a path-free support
            bundle.
          </p>
        </div>
      </header>

      {error ? (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}

      <div className={styles.policyGrid}>
        <article className={styles.card}>
          <FileArchive aria-hidden="true" className={styles.cardIcon} />
          <div className={styles.cardTitle}>
            <h2>Sanitized Collection export</h2>
            <p>
              The default bundle excludes retained values and filesystem paths. Sensitive common
              values remain tokenized.
            </p>
          </div>
          {loading ? <p role="status">Loading Collections…</p> : null}
          {!loading && !error && collections.length === 0 ? (
            <div className={styles.empty}>
              <p>No Collection is available to export yet.</p>
            </div>
          ) : null}
          {collections.length ? (
            <>
              <label className={styles.field} htmlFor="portable-collection">
                Collection
              </label>
              <select
                className={styles.control}
                id="portable-collection"
                value={selectedCollection}
                onChange={(event) => setSelectedCollection(event.target.value)}
              >
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>
                    {collection.name} · {collection.adapterCount} Integrations
                  </option>
                ))}
              </select>
              <Button asChild>
                <a href={client.collectionExportUrl(selectedCollection)}>
                  <Download aria-hidden="true" /> Download sanitized Collection
                </a>
              </Button>
            </>
          ) : null}
        </article>

        <article className={styles.card}>
          <Upload aria-hidden="true" className={styles.cardIcon} />
          <div className={styles.cardTitle}>
            <h2>Import Collection bundle</h2>
            <p>Import validates the portable contract before creating local Collection state.</p>
          </div>
          <label className={styles.field} htmlFor="collection-bundle">
            Morphism Collection bundle
          </label>
          <input
            accept="application/json,.json"
            className={styles.fileControl}
            id="collection-bundle"
            type="file"
            onChange={(event) => setBundleFile(event.target.files?.[0] ?? null)}
          />
          <Button disabled={busy || !bundleFile} onClick={() => void importSelectedBundle()}>
            {busy ? 'Importing…' : 'Import bundle'}
          </Button>
        </article>

        <article className={styles.card}>
          <Download aria-hidden="true" className={styles.cardIcon} />
          <div className={styles.cardTitle}>
            <h2>Support bundle</h2>
            <p>
              Includes sanitized configuration and audit diagnostics. Provider keys, raw prompts,
              source rows, and absolute paths are excluded.
            </p>
          </div>
          <Button asChild variant="outline">
            <a href={client.supportBundleUrl()}>
              <Download aria-hidden="true" /> Download support bundle
            </a>
          </Button>
        </article>
      </div>
    </section>
  );
}
