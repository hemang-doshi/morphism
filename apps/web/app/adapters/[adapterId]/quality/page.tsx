'use client';

import { use, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, type TargetField } from '../../../lib/api';
import { WorkspaceNav } from '../../../workspace-nav';

type Validation = {
  id: string;
  target?: string;
  rule: Record<string, unknown> & { op: string };
  severity: 'error' | 'warning';
  message?: string;
};
type Reconciliation = {
  id: string;
  op: string;
  field?: string;
  expectation?: string;
  expected?: string | number;
  tolerance?: { type: 'absolute' | 'percentage'; value: string | number };
  severity: 'error' | 'info';
};
type Fixture = {
  id: string;
  name: string;
  input: Array<Record<string, unknown>>;
  expected?: Array<Record<string, unknown>>;
  origin: 'golden' | 'generated' | 'manual';
  accepted: boolean;
  rationale?: string;
};
type Config = {
  failurePolicy: 'quarantine' | 'reject' | 'fail_job';
  validations: Validation[];
  reconciliation: Reconciliation[];
  fixtures: Fixture[];
};
type Issue = {
  row: number | null;
  field: string | null;
  ruleId: string;
  code: string;
  severity: 'error' | 'warning';
  rawValue?: unknown;
  message: string;
  remediation: string;
};
type PreviewRow = {
  sourceRow: number;
  kinds: string[];
  source: Record<string, unknown>;
  target: Record<string, unknown> | null;
  lineage: Array<{ mappingId: string; target: string; sources: string[]; operations: string[] }>;
  status: 'accepted' | 'quarantined' | 'rejected' | 'blocked' | 'warning';
  issues: Issue[];
};
type Analysis = {
  rows: PreviewRow[];
  counts: { input: number; accepted: number; rejected: number; warnings: number };
  issues: Issue[];
  reconciliation: Array<{
    id: string;
    passed: boolean;
    severity: 'error' | 'info';
    actual: string | number;
    expected: string | number;
    difference?: string;
    message: string;
  }>;
  blocking: boolean;
  policy: string;
};
type TestResult = {
  id: string;
  name: string;
  status: 'passed' | 'failed' | 'needs_expected';
  blocking: boolean;
  detail: string;
  expected?: unknown;
  actual?: unknown;
};
type QualityResponse = {
  config: Config;
  recommendedValidations: Validation[];
  analysis: Analysis;
  tests: TestResult[];
  targetFields: TargetField[];
  previewLimit: number;
  defaultPageSize: number;
};
type Tab = 'preview' | 'validation' | 'reconciliation' | 'tests';

export default function QualityWorkbench({ params }: { params: Promise<{ adapterId: string }> }) {
  const { adapterId } = use(params);
  const [data, setData] = useState<QualityResponse | null>(null);
  const [tab, setTab] = useState<Tab>('preview');
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [rowKind, setRowKind] = useState('all');
  const [relationFilter, setRelationFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [confirmFixture, setConfirmFixture] = useState('');
  const load = () =>
    api<QualityResponse>(`/api/v1/adapters/${adapterId}/quality`).then((result) => {
      setData(result);
      setSelectedRow((current) => current ?? result.analysis.rows[0]?.sourceRow ?? null);
    });
  useEffect(() => {
    void load().catch((reason) =>
      setError(reason instanceof Error ? reason.message : 'Quality workbench unavailable.'),
    );
  }, [adapterId]);
  const filtered = useMemo(
    () =>
      data?.analysis.rows.filter(
        (row) =>
          (rowKind === 'all' || row.status === rowKind || row.kinds.includes(rowKind)) &&
          (relationFilter === 'all' ||
            row.lineage.some((item) => `mapping:${item.mappingId}` === relationFilter) ||
            row.issues.some((item) => `rule:${item.ruleId}` === relationFilter)),
      ) ?? [],
    [data, relationFilter, rowKind],
  );
  const relationOptions = useMemo(() => {
    if (!data) return [];
    const mappings = new Map<string, string>();
    const rules = new Map<string, string>();
    for (const row of data.analysis.rows) {
      row.lineage.forEach((item) => mappings.set(item.mappingId, item.target));
      row.issues.forEach((item) => rules.set(item.ruleId, item.field ?? item.code));
    }
    return [
      ...[...mappings].map(([id, label]) => ({
        value: `mapping:${id}`,
        label: `Mapping · ${label}`,
      })),
      ...[...rules].map(([id, label]) => ({ value: `rule:${id}`, label: `Rule · ${label}` })),
    ];
  }, [data]);
  const pageSize = data?.defaultPageSize ?? 100;
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const active = data?.analysis.rows.find((row) => row.sourceRow === selectedRow) ?? visible[0];
  async function saveConfig(config: Config, message = 'Saving quality configuration…') {
    setBusy(message);
    setError('');
    try {
      await api(`/api/v1/adapters/${adapterId}/quality`, {
        method: 'PATCH',
        body: JSON.stringify(config),
      });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Quality configuration failed.');
    } finally {
      setBusy('');
    }
  }
  function addBaseline(row: PreviewRow) {
    if (!data) return;
    const fixture: Fixture = {
      id: `fixture_${crypto.randomUUID().replaceAll('-', '')}`,
      name: `Source row ${row.sourceRow} baseline`,
      input: [row.source],
      origin: 'manual',
      accepted: false,
    };
    void saveConfig(
      { ...data.config, fixtures: [...data.config.fixtures, fixture] },
      'Creating guarded baseline…',
    );
  }
  async function generateEdges() {
    if (!data) return;
    setBusy('Generating deterministic edge cases…');
    try {
      const result = await api<{ suggestions: Fixture[] }>(
        `/api/v1/adapters/${adapterId}/quality/fixtures/generate`,
        { method: 'POST' },
      );
      const existing = new Set(data.config.fixtures.map((item) => item.id));
      await saveConfig(
        {
          ...data.config,
          fixtures: [
            ...data.config.fixtures,
            ...result.suggestions.filter((item) => !existing.has(item.id)),
          ],
        },
        'Adding review-only fixtures…',
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Edge-case generation failed.');
      setBusy('');
    }
  }
  async function acceptExpected(id: string) {
    if (confirmFixture !== id) {
      setConfirmFixture(id);
      return;
    }
    setBusy('Computing reviewed expected output…');
    try {
      await api(`/api/v1/adapters/${adapterId}/quality/fixtures/${id}/accept-expected`, {
        method: 'POST',
        body: JSON.stringify({ confirmation: 'ACCEPT EXPECTED OUTPUT' }),
      });
      setConfirmFixture('');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Expected output could not be accepted.');
    } finally {
      setBusy('');
    }
  }
  if (!data && !error)
    return (
      <main className="workspace-shell">
        <WorkspaceNav />
        <section className="workspace">
          <div className="detail-loading">
            <i />
            <i />
            <i />
          </div>
        </section>
      </main>
    );
  return (
    <main className="workspace-shell">
      <WorkspaceNav />
      <section className="workspace quality-workspace">
        {error && (
          <div className="inline-error" role="alert">
            {error}
            <button onClick={() => setError('')}>×</button>
          </div>
        )}
        {data && (
          <>
            <header className="quality-header">
              <div>
                <p className="breadcrumbs">
                  <a href={`/adapters/${adapterId}/mapping`}>Mapping Studio</a> / Quality Workbench
                </p>
                <h1>Preview, validate, reconcile</h1>
                <p>
                  Read-only row inspection powered by the same deterministic runtime used for
                  execution.
                </p>
              </div>
              <div className="quality-state">
                <i className={data.analysis.blocking ? 'blocked' : 'ready'} />{' '}
                <span>
                  {data.analysis.blocking ? 'Blocking issues remain' : 'Quality gate ready'}
                </span>
                {busy && <small>{busy}</small>}
                <a className="button secondary" href={`/adapters/${adapterId}/review`}>
                  Review & publish →
                </a>
              </div>
            </header>
            <section className="quality-metrics">
              <article>
                <span>Sampled rows</span>
                <strong>{data.analysis.counts.input}</strong>
                <small>up to {data.previewLimit.toLocaleString()}</small>
              </article>
              <article>
                <span>Accepted</span>
                <strong>{data.analysis.counts.accepted}</strong>
                <small>preview policy result</small>
              </article>
              <article className="danger">
                <span>
                  {data.config.failurePolicy === 'quarantine'
                    ? 'Quarantined'
                    : data.config.failurePolicy === 'reject'
                      ? 'Rejected'
                      : 'Job-blocking rows'}
                </span>
                <strong>{data.analysis.counts.rejected}</strong>
                <small>
                  {data.analysis.issues.filter((item) => item.severity === 'error').length} blocking
                  issues
                </small>
              </article>
              <article>
                <span>Warnings</span>
                <strong>{data.analysis.counts.warnings}</strong>
                <small>non-blocking review</small>
              </article>
              <article>
                <span>Tests</span>
                <strong>
                  {data.tests.filter((item) => item.status === 'passed').length}/{data.tests.length}
                </strong>
                <small>blocking suite</small>
              </article>
            </section>
            <nav className="quality-tabs" aria-label="Quality workbench views">
              {(['preview', 'validation', 'reconciliation', 'tests'] as Tab[]).map((item) => (
                <button
                  key={item}
                  className={tab === item ? 'active' : ''}
                  onClick={() => setTab(item)}
                >
                  {item === 'tests' ? 'Test Bench' : title(item)}
                </button>
              ))}
            </nav>
            {tab === 'preview' && (
              <section className="preview-workbench">
                <aside>
                  <header>
                    <div>
                      <p className="eyebrow">Sample navigator</p>
                      <strong>{filtered.length} rows</strong>
                    </div>
                    <select
                      aria-label="Filter preview rows"
                      value={rowKind}
                      onChange={(event) => {
                        setRowKind(event.target.value);
                        setPage(0);
                      }}
                    >
                      <option value="all">All sampled rows</option>
                      <option value="representative">First valid rows</option>
                      <option value="failing">Profile failures</option>
                      <option value="outlier">Outliers</option>
                      <option value="quarantined">Quarantined</option>
                      <option value="rejected">Rejected</option>
                      <option value="blocked">Job-blocking</option>
                      <option value="warning">Warnings</option>
                      <option value="accepted">Accepted</option>
                    </select>
                    <select
                      aria-label="Filter by mapping or validation"
                      value={relationFilter}
                      onChange={(event) => {
                        setRelationFilter(event.target.value);
                        setPage(0);
                      }}
                    >
                      <option value="all">All mappings and rules</option>
                      {relationOptions.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </header>
                  <div className="preview-row-list">
                    {visible.map((row) => (
                      <button
                        key={row.sourceRow}
                        className={`${active?.sourceRow === row.sourceRow ? 'selected' : ''} ${row.status}`}
                        onClick={() => setSelectedRow(row.sourceRow)}
                      >
                        <span>
                          <strong>Row {row.sourceRow.toLocaleString()}</strong>
                          <small>{row.kinds.join(' · ')}</small>
                        </span>
                        <i>{row.status}</i>
                        <b>{row.issues.length}</b>
                      </button>
                    ))}
                  </div>
                  <footer>
                    <button disabled={!page} onClick={() => setPage((value) => value - 1)}>
                      ← Previous
                    </button>
                    <span>
                      {page + 1}/{Math.max(1, Math.ceil(filtered.length / pageSize))}
                    </span>
                    <button
                      disabled={(page + 1) * pageSize >= filtered.length}
                      onClick={() => setPage((value) => value + 1)}
                    >
                      Next →
                    </button>
                  </footer>
                </aside>
                <div className="row-comparison">
                  {active ? (
                    <>
                      <header>
                        <div>
                          <p className="eyebrow">
                            Read-only row {active.sourceRow.toLocaleString()}
                          </p>
                          <h2>
                            Source <span>→</span> target
                          </h2>
                        </div>
                        <div>
                          <i
                            className={`call-status ${active.status === 'quarantined' ? 'failed' : 'received'}`}
                          >
                            {active.status}
                          </i>
                          <button className="button secondary" onClick={() => addBaseline(active)}>
                            Create golden baseline
                          </button>
                        </div>
                      </header>
                      <div className="comparison-grid">
                        <ValuePanel title="Source values" values={active.source} />
                        <ValuePanel
                          title="Target values + lineage"
                          values={flatten(active.target ?? {})}
                          lineage={active.lineage}
                        />
                      </div>
                      {active.issues.length > 0 && (
                        <section className="row-issues">
                          <strong>
                            Affected by {active.issues.length} rule
                            {active.issues.length === 1 ? '' : 's'}
                          </strong>
                          {active.issues.map((issue) => (
                            <article key={`${issue.ruleId}-${issue.code}`}>
                              <i className={issue.severity}>{issue.severity}</i>
                              <div>
                                <strong>
                                  {issue.field ?? 'Transformation'} · {issue.code}
                                </strong>
                                <p>
                                  {issue.message} {issue.remediation}
                                </p>
                              </div>
                            </article>
                          ))}
                        </section>
                      )}
                    </>
                  ) : (
                    <div className="empty-control">
                      <p>No rows match this filter.</p>
                    </div>
                  )}
                </div>
              </section>
            )}
            {tab === 'validation' && <ValidationBuilder data={data} saveConfig={saveConfig} />}
            {tab === 'reconciliation' && (
              <ReconciliationBuilder data={data} saveConfig={saveConfig} />
            )}
            {tab === 'tests' && (
              <section className="test-bench">
                <header>
                  <div>
                    <p className="eyebrow">Publishable contract suite</p>
                    <h2>Deterministic Test Bench</h2>
                    <p>Golden output changes require a separate confirmed action.</p>
                  </div>
                  <button
                    className="button secondary"
                    disabled={Boolean(busy)}
                    onClick={() => void generateEdges()}
                  >
                    Generate edge cases
                  </button>
                </header>
                <div className="test-layout">
                  <div className="test-results">
                    {data.tests.map((test) => (
                      <article key={test.id} className={test.status}>
                        <i>
                          {test.status === 'passed' ? '✓' : test.status === 'failed' ? '×' : '!'}
                        </i>
                        <div>
                          <strong>{test.name}</strong>
                          <p>{test.detail}</p>
                          {test.status === 'failed' && test.actual !== undefined && (
                            <details>
                              <summary>Inspect diff evidence</summary>
                              <pre>
                                {JSON.stringify(
                                  { expected: test.expected, actual: test.actual },
                                  null,
                                  2,
                                )}
                              </pre>
                            </details>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                  <aside className="fixture-list">
                    <header>
                      <strong>Reviewed fixtures</strong>
                      <span>{data.config.fixtures.length}</span>
                    </header>
                    {data.config.fixtures.map((fixture) => (
                      <article key={fixture.id}>
                        <div>
                          <strong>{fixture.name}</strong>
                          <span>
                            {fixture.origin} · {fixture.input.length} row
                            {fixture.input.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        {fixture.rationale && <p>{fixture.rationale}</p>}
                        <footer>
                          <i>{fixture.expected ? 'golden locked' : 'expected missing'}</i>
                          <button
                            className={confirmFixture === fixture.id ? 'confirm' : ''}
                            onClick={() => void acceptExpected(fixture.id)}
                          >
                            {confirmFixture === fixture.id
                              ? 'Confirm accept expected output'
                              : fixture.expected
                                ? 'Re-accept changed output'
                                : 'Accept expected output'}
                          </button>
                        </footer>
                      </article>
                    ))}
                    {!data.config.fixtures.length && (
                      <div className="empty-control">
                        <p>Create a baseline from Preview or generate review-only edge cases.</p>
                      </div>
                    )}
                  </aside>
                </div>
              </section>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function ValidationBuilder({
  data,
  saveConfig,
}: {
  data: QualityResponse;
  saveConfig: (config: Config, message?: string) => Promise<void>;
}) {
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const op = String(form.get('op'));
    const target = String(form.get('target'));
    const value = String(form.get('value') ?? '');
    let rule: Record<string, unknown> = { op };
    if (op === 'type') rule = { op, type: value || 'string' };
    if (op === 'enum' || op === 'prohibited_value')
      rule = {
        op,
        values: value
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      };
    if (op === 'minimum' || op === 'maximum' || op === 'decimal_precision')
      rule = { op, [op === 'decimal_precision' ? 'maximum' : 'value']: Number(value) };
    if (op === 'pattern') rule = { op, pattern: value };
    const validation: Validation = {
      id: `val_${crypto.randomUUID().replaceAll('-', '')}`,
      target,
      rule: rule as Validation['rule'],
      severity: form.get('severity') === 'warning' ? 'warning' : 'error',
    };
    void saveConfig({ ...data.config, validations: [...data.config.validations, validation] });
    event.currentTarget.reset();
  }
  const distribution = [
    ...new Map(
      data.analysis.issues.map((issue) => [
        issue.code,
        {
          code: issue.code,
          count: data.analysis.issues.filter((item) => item.code === issue.code).length,
        },
      ]),
    ).values(),
  ].sort((a, b) => b.count - a.count);
  return (
    <section className="builder-grid">
      <div className="builder-card">
        <header>
          <div>
            <p className="eyebrow">Rule builder</p>
            <h2>Validation policy</h2>
          </div>
          <button
            className="text-button"
            onClick={() =>
              void saveConfig(
                { ...data.config, validations: data.recommendedValidations },
                'Applying target schema rules…',
              )
            }
          >
            Use target schema rules
          </button>
        </header>
        <label className="policy-select">
          Invalid-row behavior
          <select
            value={data.config.failurePolicy}
            onChange={(event) =>
              void saveConfig({
                ...data.config,
                failurePolicy: event.target.value as Config['failurePolicy'],
              })
            }
          >
            <option value="quarantine">Quarantine invalid rows (default)</option>
            <option value="reject">Reject invalid rows</option>
            <option value="fail_job">Fail the whole job</option>
          </select>
        </label>
        <form className="rule-form" onSubmit={add}>
          <label>
            Target
            <select name="target">
              {data.targetFields
                .filter((field) => field.type !== 'object')
                .map((field) => (
                  <option key={field.path}>{field.path}</option>
                ))}
            </select>
          </label>
          <label>
            Rule
            <select name="op">
              <option>required</option>
              <option>type</option>
              <option>enum</option>
              <option>pattern</option>
              <option>minimum</option>
              <option>maximum</option>
              <option>unique</option>
              <option>decimal_precision</option>
              <option>prohibited_value</option>
            </select>
          </label>
          <label>
            Value / comma list
            <input name="value" placeholder="Optional for required/unique" />
          </label>
          <label>
            Severity
            <select name="severity">
              <option value="error">Blocking error</option>
              <option value="warning">Warning</option>
            </select>
          </label>
          <button className="button primary">Add reusable rule</button>
        </form>
        <div className="configured-rules">
          {data.config.validations.map((rule) => (
            <article key={rule.id}>
              <div>
                <strong>{rule.target ?? 'row'}</strong>
                <code>{rule.rule.op}</code>
                <i>{rule.severity}</i>
              </div>
              <button
                onClick={() =>
                  void saveConfig({
                    ...data.config,
                    validations: data.config.validations.filter((item) => item.id !== rule.id),
                  })
                }
              >
                Remove
              </button>
            </article>
          ))}
        </div>
      </div>
      <div className="builder-card">
        <p className="eyebrow">Failure distribution</p>
        <h2>{data.analysis.issues.length} observed issues</h2>
        <div className="distribution-list">
          {distribution.map((item) => (
            <div key={item.code}>
              <span>{item.code}</span>
              <i>
                <i
                  style={{
                    width: `${Math.max(4, (item.count / Math.max(1, data.analysis.issues.length)) * 100)}%`,
                  }}
                />
              </i>
              <strong>{item.count}</strong>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ReconciliationBuilder({
  data,
  saveConfig,
}: {
  data: QualityResponse;
  saveConfig: (config: Config, message?: string) => Promise<void>;
}) {
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const op = String(form.get('op'));
    const expected = String(form.get('expected') ?? '').trim();
    const field = String(form.get('field') ?? '').trim();
    const item: Reconciliation = {
      id: `rec_${crypto.randomUUID().replaceAll('-', '')}`,
      op,
      severity: form.get('severity') === 'info' ? 'info' : 'error',
      ...(op === 'row_count' ? { expectation: 'input_equals_accepted_plus_rejected' } : {}),
      ...(field ? { field } : {}),
      ...(expected ? { expected } : {}),
    };
    void saveConfig({ ...data.config, reconciliation: [...data.config.reconciliation, item] });
    event.currentTarget.reset();
  }
  return (
    <section className="builder-grid">
      <div className="builder-card">
        <p className="eyebrow">Balance builder</p>
        <h2>Reconciliation checks</h2>
        <form className="rule-form" onSubmit={add}>
          <label>
            Check
            <select name="op">
              <option value="row_count">Row count balance</option>
              <option value="sum">Aggregate sum</option>
              <option value="null_count">Null count</option>
              <option value="unique_count">Unique count</option>
              <option value="minimum">Minimum</option>
              <option value="maximum">Maximum</option>
              <option value="identifier_hash">Identifier hash</option>
            </select>
          </label>
          <label>
            Target field
            <input name="field" placeholder="Not needed for row balance" />
          </label>
          <label>
            Expected
            <input name="expected" placeholder="Exact by default" />
          </label>
          <label>
            Severity
            <select name="severity">
              <option value="error">Blocking</option>
              <option value="info">Informational</option>
            </select>
          </label>
          <button className="button primary">Add reconciliation</button>
        </form>
        <div className="configured-rules">
          {data.config.reconciliation.map((rule) => (
            <article key={rule.id}>
              <div>
                <strong>{rule.op.replaceAll('_', ' ')}</strong>
                <code>{rule.field ?? rule.expectation}</code>
                <i>{rule.severity}</i>
              </div>
              <button
                onClick={() =>
                  void saveConfig({
                    ...data.config,
                    reconciliation: data.config.reconciliation.filter(
                      (item) => item.id !== rule.id,
                    ),
                  })
                }
              >
                Remove
              </button>
            </article>
          ))}
        </div>
      </div>
      <div className="builder-card">
        <p className="eyebrow">Current sampled result</p>
        <h2>
          {data.analysis.reconciliation.length
            ? `${data.analysis.reconciliation.filter((item) => item.passed).length}/${data.analysis.reconciliation.length} passing`
            : 'No checks configured'}
        </h2>
        <div className="reconciliation-results">
          {data.analysis.reconciliation.map((item) => (
            <article key={item.id} className={item.passed ? 'passed' : 'failed'}>
              <i>{item.passed ? '✓' : '×'}</i>
              <div>
                <strong>{item.id}</strong>
                <p>{item.message}</p>
                <code>
                  actual {item.actual} · expected {item.expected} · difference{' '}
                  {item.difference ?? 'n/a'}
                </code>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function ValuePanel({
  title,
  values,
  lineage = [],
}: {
  title: string;
  values: Record<string, unknown>;
  lineage?: PreviewRow['lineage'];
}) {
  return (
    <section className="value-panel">
      <header>
        <strong>{title}</strong>
        <span>{Object.keys(values).length} values</span>
      </header>
      <div>
        {Object.entries(values).map(([key, value]) => {
          const trace = lineage.find((item) => item.target === key);
          return (
            <article key={key}>
              <span>
                <strong>{key}</strong>
                {trace && (
                  <small>
                    {trace.sources.join(' + ')} · {trace.operations.join(' → ')} · {trace.mappingId}
                  </small>
                )}
              </span>
              <code>
                {value === null
                  ? 'null'
                  : typeof value === 'object'
                    ? JSON.stringify(value)
                    : String(value)}
              </code>
            </article>
          );
        })}
      </div>
    </section>
  );
}
function flatten(value: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, child]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return child && typeof child === 'object' && !Array.isArray(child)
        ? Object.entries(flatten(child as Record<string, unknown>, path))
        : [[path, child]];
    }),
  );
}
function title(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
