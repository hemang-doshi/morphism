import { ThemeToggle } from '../theme-toggle';

const projects: never[] = [];

export default function Dashboard() {
  return (
    <main className="workspace-shell">
      <aside className="sidebar">
        <a className="brand" href="/"><span className="brand-mark"><i /><i /><i /></span><span>Morphism</span></a>
        <nav aria-label="Workspace">
          <a className="active" href="/dashboard"><span>⌂</span> Projects</a>
          <a href="/dashboard"><span>⌘</span> Executions</a>
          <a href="/dashboard"><span>◇</span> Audit</a>
        </nav>
        <div className="sidebar-bottom">
          <ThemeToggle />
          <a href="/dashboard"><span>◉</span> Privacy console</a>
          <a href="/dashboard"><span>⚙</span> Settings</a>
          <span className="local-badge"><i /> Local mode · offline ready</span>
        </div>
      </aside>

      <section className="workspace">
        <header className="workspace-header">
          <div><p className="eyebrow">Personal workspace</p><h1>Projects</h1></div>
          <button type="button">＋ New project</button>
        </header>
        {projects.length === 0 && (
          <div className="empty-state">
            <div className="empty-illustration" aria-hidden="true"><span>CSV</span><i /><span>JSON</span></div>
            <p className="eyebrow">A clean workbench</p>
            <h2>Compile your first partner adapter</h2>
            <p>Begin with the supplier catalogue sample or bring a CSV, TSV, XLSX, JSON, or NDJSON file. Nothing leaves this device.</p>
            <div className="actions">
              <button className="button primary" type="button">Use supplier sample ↗</button>
              <button className="button secondary" type="button">Create empty project</button>
            </div>
            <div className="empty-facts"><span>◉ Raw data local</span><span>◇ AI optional</span><span>⌁ Portable output</span></div>
          </div>
        )}
      </section>
    </main>
  );
}
