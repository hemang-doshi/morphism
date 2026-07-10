'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api, type Project } from '../lib/api';
import { WorkspaceNav } from '../workspace-nav';

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[] | null>(null); const [error, setError] = useState(''); const [showForm, setShowForm] = useState(false); const [archived, setArchived] = useState(false); const router = useRouter();
  const load = async () => { setError(''); try { setProjects(await api<Project[]>(`/api/v1/projects${archived ? '?archived=true' : ''}`)); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Projects could not be loaded.'); } };
  useEffect(() => { void load(); }, [archived]);
  async function create(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); try { const project = await api<Project>('/api/v1/projects', { method: 'POST', body: JSON.stringify({ name: form.get('name'), partnerName: form.get('partnerName'), description: form.get('description') }) }); router.push(`/projects/${project.id}`); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Project could not be created.'); } }
  async function archive(project: Project) { await api(`/api/v1/projects/${project.id}`, { method: 'PATCH', body: JSON.stringify({ action: project.status === 'archived' ? 'restore' : 'archive' }) }); await load(); }

  return <main className="workspace-shell"><WorkspaceNav /><section className="workspace">
    <header className="workspace-header"><div><p className="eyebrow">Personal workspace</p><h1>Projects</h1></div><button type="button" onClick={() => setShowForm(true)}>＋ New project</button></header>
    <div className="toolbar"><button className={!archived ? 'selected' : ''} onClick={() => setArchived(false)}>Active</button><button className={archived ? 'selected' : ''} onClick={() => setArchived(true)}>All projects</button><span>{projects?.length ?? 0} projects · raw files local by default</span></div>
    {error && <div className="state-panel error-state" role="alert"><strong>Workspace unavailable</strong><p>{error}</p><button onClick={() => void load()}>Try again</button></div>}
    {!error && projects === null && <div className="project-grid" aria-label="Loading projects">{[1,2,3].map((item) => <div className="project-card skeleton" key={item} />)}</div>}
    {!error && projects?.length === 0 && <div className="empty-state"><div className="empty-illustration"><span>CSV</span><i /><span>JSON</span></div><p className="eyebrow">A clean workbench</p><h2>Compile your first partner adapter</h2><p>Bring a CSV, TSV, XLSX, JSON, or NDJSON file. Nothing leaves this device.</p><button className="button primary" onClick={() => setShowForm(true)}>Create project ↗</button></div>}
    {projects && projects.length > 0 && <div className="project-grid">{projects.map((project, index) => <article className="project-card" key={project.id}>
      <div className="card-index">{String(index + 1).padStart(2,'0')} <span className={`status-pill ${project.status}`}>{project.status}</span></div><h2><a href={`/projects/${project.id}`}>{project.name}</a></h2><p>{project.description || 'A local partner data integration.'}</p>
      <dl><div><dt>Partner</dt><dd>{project.partnerName || 'Not set'}</dd></div><div><dt>Adapters</dt><dd>{project.adapterCount}</dd></div><div><dt>Updated</dt><dd>{new Date(project.updatedAt).toLocaleDateString()}</dd></div></dl>
      <footer><a href={`/projects/${project.id}`}>Open project →</a><button onClick={() => void archive(project)}>{project.status === 'archived' ? 'Restore' : 'Archive'}</button></footer>
    </article>)}</div>}
    {showForm && <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowForm(false)}><form className="modal" onSubmit={create} onMouseDown={(event) => event.stopPropagation()}><p className="eyebrow">New local project</p><h2>Name the partner relationship</h2><label>Project name<input name="name" required maxLength={100} autoFocus placeholder="Acme supplier catalogue" /></label><label>Partner name<input name="partnerName" maxLength={100} placeholder="Acme Supplies" /></label><label>Description<textarea name="description" maxLength={1000} placeholder="What this integration delivers" /></label><div className="actions"><button className="button primary">Create project</button><button className="button secondary" type="button" onClick={() => setShowForm(false)}>Cancel</button></div><small>Saved only to your local Morphism database.</small></form></div>}
  </section></main>;
}
