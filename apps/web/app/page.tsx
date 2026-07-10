import { ThemeToggle } from './theme-toggle';

const Arrow = () => <span aria-hidden="true">↗</span>;

export default function Home() {
  return (
    <main className="landing">
      <nav className="topbar" aria-label="Primary navigation">
        <a className="brand" href="#top" aria-label="Morphism home">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>Morphism</span>
        </a>
        <div className="nav-meta">
          <span className="local-badge"><i /> Local mode</span>
          <ThemeToggle />
          <a href="/dashboard">Open workspace <Arrow /></a>
        </div>
      </nav>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">Partner data, made dependable</p>
          <h1>Turn the file you received into the adapter you can trust.</h1>
          <p className="lede">
            Profile unfamiliar data, resolve ambiguity, and compile a portable TypeScript adapter.
            The raw file stays on your machine. The result runs anywhere.
          </p>
          <div className="actions">
            <a className="button primary" href="/dashboard">Start with sample data <Arrow /></a>
            <a className="button secondary" href="/dashboard">Create an empty project</a>
          </div>
          <p className="privacy-note"><span>◉</span> No account · No Docker · AI optional</p>
        </div>

        <div className="compiler-card" aria-label="Source to target adapter example">
          <div className="card-chrome">
            <span>supplier_catalogue.xlsx</span>
            <span className="status-dot">Profiled</span>
          </div>
          <div className="mapping-row">
            <div><small>Source</small><strong>item_code</strong><code>"SKU-1842"</code></div>
            <div className="mapping-line"><i /><span>rename</span><i /></div>
            <div><small>Target</small><strong>product.sku</strong><code>"SKU-1842"</code></div>
          </div>
          <div className="mapping-row">
            <div><small>Source</small><strong>price</strong><code>"₹1,249.00"</code></div>
            <div className="mapping-line review"><i /><span>review</span><i /></div>
            <div><small>Target</small><strong>pricing.listPriceMinor</strong><code>124900</code></div>
          </div>
          <div className="compile-footer">
            <span><i /> 26 required fields mapped</span><strong>Compile adapter →</strong>
          </div>
        </div>
      </section>

      <section className="principles" aria-label="Product principles">
        <article><span>01</span><h2>Inspect before you transform</h2><p>Profiles, lineage, validation, and reconciliation make every decision reviewable.</p></article>
        <article><span>02</span><h2>Resolve uncertainty explicitly</h2><p>Heuristics suggest. AI assists when invited. Humans approve semantic choices.</p></article>
        <article><span>03</span><h2>Keep the contract portable</h2><p>Export the versioned contract, tests, runtime, audit evidence, and generated adapter.</p></article>
      </section>
    </main>
  );
}
