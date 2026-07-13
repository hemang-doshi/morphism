'use client';

import { Download, FileArchive, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { API_URL, api, type Project } from '@/app/lib/api';

import { SettingsSectionNav } from './settings-section-nav';
import styles from './settings.module.css';

export type PortabilityClient = {
  listProjects: () => Promise<Project[]>;
  importBundle: (bundle: unknown) => Promise<{ projectId?: string }>;
  projectExportUrl: (projectId: string) => string;
  supportBundleUrl: () => string;
};

const defaultClient: PortabilityClient = {
  listProjects: () => api<Project[]>('/api/v1/projects'),
  importBundle: (bundle) =>
    api('/api/v1/projects/import', { method: 'POST', body: JSON.stringify(bundle) }),
  projectExportUrl: (projectId) =>
    `${API_URL}/api/v1/projects/${encodeURIComponent(projectId)}/export`,
  supportBundleUrl: () => `${API_URL}/api/v1/support-bundle`,
};

export function PortabilitySettings({
  client = defaultClient,
}: {
  client?: PortabilityClient;
}) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState('');
  const [bundleFile, setBundleFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    client
      .listProjects()
      .then((items) => {
        if (!active) return;
        setProjects(items);
        setSelectedProject(items[0]?.id ?? '');
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'Project collections are unavailable.');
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
      setError('Choose a Morphism project bundle first.');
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
      const items = await client.listProjects();
      setProjects(items);
      if (!items.some((item) => item.id === selectedProject)) setSelectedProject(items[0]?.id ?? '');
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
        <p>Local workspace operations</p>
        <h1>Portability &amp; support</h1>
        <span>
          Export a sanitized project bundle for transfer or capture a path-free support bundle.
        </span>
      </header>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}

      <div className={styles.grid}>
        <article className={styles.card}>
          <FileArchive aria-hidden="true" />
          <div>
            <h2>Sanitized project export</h2>
            <p>
              The default bundle excludes retained values and filesystem paths. Sensitive common
              values remain tokenized.
            </p>
          </div>
          {loading ? <p role="status">Loading collections…</p> : null}
          {!loading && projects.length === 0 ? (
            <p>No project collection is available to export yet.</p>
          ) : null}
          {projects.length ? (
            <>
              <label htmlFor="portable-project">Project collection</label>
              <select
                id="portable-project"
                value={selectedProject}
                onChange={(event) => setSelectedProject(event.target.value)}
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name} · {project.adapterCount} Integrations
                  </option>
                ))}
              </select>
              <Button asChild>
                <a href={client.projectExportUrl(selectedProject)}>
                  <Download aria-hidden="true" /> Download sanitized collection
                </a>
              </Button>
            </>
          ) : null}
        </article>

        <article className={styles.card}>
          <Upload aria-hidden="true" />
          <div>
            <h2>Import project bundle</h2>
            <p>Import validates the portable contract before creating local project state.</p>
          </div>
          <label htmlFor="project-bundle">Morphism project bundle</label>
          <input
            id="project-bundle"
            type="file"
            accept="application/json,.json"
            onChange={(event) => setBundleFile(event.target.files?.[0] ?? null)}
          />
          <Button disabled={busy || !bundleFile} onClick={() => void importSelectedBundle()}>
            {busy ? 'Importing…' : 'Import bundle'}
          </Button>
        </article>

        <article className={styles.card}>
          <Download aria-hidden="true" />
          <div>
            <h2>Support bundle</h2>
            <p>
              Includes sanitized configuration and audit diagnostics. Provider keys, raw prompts,
              source rows, and absolute paths are excluded.
            </p>
          </div>
          <Button variant="outline" asChild>
            <a href={client.supportBundleUrl()}>
              <Download aria-hidden="true" /> Download support bundle
            </a>
          </Button>
        </article>
      </div>
    </section>
  );
}
