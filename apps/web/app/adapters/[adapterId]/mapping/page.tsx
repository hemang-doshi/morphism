'use client';

import { use, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  api,
  type Adapter,
  type Project,
  type Source,
  type TargetField,
} from '../../../lib/api';
import { WorkspaceNav } from '../../../workspace-nav';

type MappingStatus =
  | 'unmapped'
  | 'suggested'
  | 'approved'
  | 'rejected'
  | 'needs_clarification'
  | 'invalid'
  | 'intentionally_ignored'
  | 'deprecated';
type TransformNode = Record<string, unknown>;
type Mapping = {
  id: string;
  target: string;
  sources: string[];
  transform: TransformNode;
  status: MappingStatus;
  locked?: boolean;
  aliases?: string[];
  reversible: 'full' | 'partial' | 'none';
  lossy?: boolean;
  assumptions?: Array<{ id: string; text: string; evidence_ref?: string }>;
  suggestion?: {
    mapping_type: 'direct' | 'transformed' | 'composite';
    deterministic_score: number;
    model_score?: number;
    combined_confidence: number;
    evidence: string[];
    assumptions: string[];
    risks: string[];
    human_approval_required: boolean;
  };
};
type Ignored = { name: string; reason?: string };
type Workspace = {
  adapter: Adapter;
  project: Project;
  sources: Source[];
  target: { schema_json?: string; name?: string; version?: number } | null;
  targetFields: TargetField[];
  draft: { mappings?: Mapping[]; ignoredSources?: Ignored[] };
};
type Suggestion = {
  id: string;
  target: string;
  sources: string[];
  transform: TransformNode;
  reversible: 'full' | 'partial' | 'none';
  lossy: boolean;
  confidenceState: string;
  mappingType: string;
  requiresApproval: true;
  deterministicScore: number;
  combinedConfidence: number;
  evidence: string[];
  assumptions: string[];
  risks: string[];
};
type Snapshot = { mappings: Mapping[]; ignored: Ignored[] };

export default function MappingStudio({ params }: { params: Promise<{ adapterId: string }> }) {
  const { adapterId } = use(params);
  const [data, setData] = useState<Workspace | null>(null);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [ignored, setIgnored] = useState<Ignored[]>([]);
  const [sourceQuery, setSourceQuery] = useState('');
  const [targetQuery, setTargetQuery] = useState('');
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [selectedTarget, setSelectedTarget] = useState('');
  const [selectedMapping, setSelectedMapping] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState('');
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [ignoreReason, setIgnoreReason] = useState('');
  const sourceScroll = useRef<HTMLDivElement>(null);
  const targetScroll = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    void api<Workspace>(`/api/v1/adapters/${adapterId}`)
      .then((workspace) => {
        setData(workspace);
        setMappings(workspace.draft.mappings ?? []);
        setIgnored(workspace.draft.ignoredSources ?? []);
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'Mapping workspace unavailable.'),
      );
  }, [adapterId]);
  const source = data?.sources.find((item) => item.status === 'ready' && item.profile);
  const sourceFields = useMemo(
    () =>
      source?.profile?.fields.filter((field) =>
        field.name.toLowerCase().includes(sourceQuery.toLowerCase()),
      ) ?? [],
    [source, sourceQuery],
  );
  const targetFields = useMemo(
    () =>
      data?.targetFields.filter(
        (field) =>
          field.type !== 'object' && field.path.toLowerCase().includes(targetQuery.toLowerCase()),
      ) ?? [],
    [data, targetQuery],
  );
  const sourceVirtual = useVirtualizer({
    count: sourceFields.length,
    getScrollElement: () => sourceScroll.current,
    estimateSize: () => 66,
    overscan: 7,
  });
  const targetVirtual = useVirtualizer({
    count: targetFields.length,
    getScrollElement: () => targetScroll.current,
    estimateSize: () => 66,
    overscan: 7,
  });
  const mappedTargets = new Set(
    mappings
      .filter((item) => item.status === 'approved' || item.status === 'suggested')
      .map((item) => item.target),
  );
  const required =
    data?.targetFields.filter((field) => field.type !== 'object' && field.required) ?? [];
  const unresolvedRequired = required.filter(
    (field) => !mappings.some((item) => item.target === field.path && item.status === 'approved'),
  );
  const activeMapping = mappings.find((item) => item.id === selectedMapping);
  const clarificationCount = mappings.filter(
    (item) => item.status === 'needs_clarification',
  ).length;
  const riskCount = mappings.filter(
    (item) => item.status === 'invalid' || item.lossy || item.suggestion?.risks.length,
  ).length;
  const issueCount = new Set([
    ...unresolvedRequired.map((field) => field.path),
    ...mappings
      .filter(
        (item) =>
          item.status === 'needs_clarification' ||
          item.status === 'invalid' ||
          item.lossy ||
          item.suggestion?.risks.length,
      )
      .map((item) => item.target),
  ]).size;
  async function persist(next: Snapshot, rollback: Snapshot) {
    try {
      const result = await api<{ savedAt: string }>(`/api/v1/adapters/${adapterId}/mappings`, {
        method: 'PATCH',
        body: JSON.stringify({ mappings: next.mappings, ignoredSources: next.ignored }),
      });
      setSavedAt(new Date(result.savedAt).toLocaleTimeString());
    } catch (reason) {
      setMappings(rollback.mappings);
      setIgnored(rollback.ignored);
      setError(reason instanceof Error ? reason.message : 'Draft autosave failed.');
    }
  }
  function apply(next: Snapshot, history = true) {
    const rollback = { mappings, ignored };
    if (history) {
      setPast((items) => [...items, rollback].slice(-50));
      setFuture([]);
    }
    setMappings(next.mappings);
    setIgnored(next.ignored);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void persist(next, rollback), 250);
  }
  function undo() {
    const previous = past.at(-1);
    if (!previous) return;
    setFuture((items) => [{ mappings, ignored }, ...items]);
    setPast((items) => items.slice(0, -1));
    apply(previous, false);
  }
  function redo() {
    const next = future[0];
    if (!next) return;
    setPast((items) => [...items, { mappings, ignored }]);
    setFuture((items) => items.slice(1));
    apply(next, false);
  }
  async function generate() {
    setBusy('Scoring deterministic evidence…');
    setError('');
    try {
      const result = await api<{ suggestions: Suggestion[] }>(
        `/api/v1/adapters/${adapterId}/suggestions/heuristic`,
        { method: 'POST' },
      );
      const retained = mappings.filter((item) => item.status === 'approved' || item.locked);
      const retainedTargets = new Set(retained.map((item) => item.target));
      const suggestions = result.suggestions
        .filter((item) => item.sources.length && !retainedTargets.has(item.target))
        .map(
          (item): Mapping => ({
            id: item.id,
            target: item.target,
            sources: item.sources,
            transform: item.transform,
            status:
              item.confidenceState === 'invalid'
                ? 'invalid'
                : item.confidenceState === 'clarification'
                  ? 'needs_clarification'
                  : 'suggested',
            reversible: item.reversible,
            lossy: item.lossy,
            suggestion: {
              mapping_type: item.mappingType as 'direct' | 'transformed' | 'composite',
              deterministic_score: item.deterministicScore ?? 0,
              combined_confidence: item.combinedConfidence ?? 0,
              evidence: item.evidence ?? [],
              assumptions: (item.assumptions as unknown as string[]) ?? [],
              risks: item.risks ?? [],
              human_approval_required: true,
            },
          }),
        );
      apply({ mappings: [...retained, ...suggestions], ignored });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Suggestions failed.');
    } finally {
      setBusy('');
    }
  }
  function createManual() {
    if (!selectedTarget || !selectedSources.length) return;
    const transform =
      selectedSources.length === 1
        ? { op: 'identity', input: { op: 'field', name: selectedSources[0] } }
        : { op: 'coalesce', inputs: selectedSources.map((name) => ({ op: 'field', name })) };
    const mapping: Mapping = {
      id: `map_${crypto.randomUUID().replaceAll('-', '')}`,
      target: selectedTarget,
      sources: selectedSources,
      transform,
      status: 'approved',
      reversible: selectedSources.length === 1 ? 'full' : 'partial',
      assumptions: [],
    };
    apply({
      mappings: [...mappings.filter((item) => item.target !== selectedTarget), mapping],
      ignored,
    });
    setSelectedMapping(mapping.id);
  }
  function patchMapping(id: string, patch: Partial<Mapping>) {
    apply({
      mappings: mappings.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      ignored,
    });
  }
  function ignoreSelected() {
    const name = selectedSources[0];
    const field = source?.profile?.fields.find((item) => item.name === name);
    if (!name || !field) return;
    if (
      (field.candidateIdentifier ||
        field.neverShareable ||
        field.sensitiveKinds.some((kind) => kind === 'restricted' || kind === 'financial')) &&
      !ignoreReason.trim()
    ) {
      setError(`A reason is required to ignore ${name}.`);
      return;
    }
    apply({
      mappings,
      ignored: [
        ...ignored.filter((item) => item.name !== name),
        { name, ...(ignoreReason.trim() ? { reason: ignoreReason.trim() } : {}) },
      ],
    });
    setSelectedSources([]);
    setIgnoreReason('');
  }
  function useRecipe(recipe: string) {
    if (!activeMapping) return;
    const inputs = activeMapping.sources.map((name) => ({ op: 'field', name }));
    let transform: TransformNode = inputs[0] ?? { op: 'literal', value: null };
    if (recipe === 'trim') transform = { op: 'trim', input: inputs[0] };
    if (recipe === 'uppercase') transform = { op: 'uppercase', input: inputs[0] };
    if (recipe === 'lowercase') transform = { op: 'lowercase', input: inputs[0] };
    if (recipe === 'title_case') transform = { op: 'title_case', input: inputs[0] };
    if (recipe === 'coalesce') transform = { op: 'coalesce', inputs };
    if (recipe === 'concatenate') transform = { op: 'concatenate', inputs, separator: ' ' };
    if (recipe === 'currency_to_minor')
      transform = {
        op: 'currency_to_minor',
        input: inputs[0],
        currency: 'INR',
        rounding: 'half_up',
      };
    if (recipe === 'parse_date')
      transform = { op: 'parse_date', input: inputs[0], formats: ['YYYY-MM-DD', 'DD/MM/YYYY'] };
    patchMapping(activeMapping.id, {
      transform,
      reversible: recipe === 'identity' ? 'full' : 'partial',
      lossy: recipe === 'currency_to_minor',
    });
  }
  function updateRawTransform(value: string) {
    if (!activeMapping) return;
    try {
      patchMapping(activeMapping.id, { transform: JSON.parse(value) as TransformNode });
    } catch {
      setError('Transformation JSON must be valid before it can be saved.');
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
      <section className="workspace mapping-workspace">
        {error && (
          <div className="inline-error" role="alert">
            {error}
            <button onClick={() => setError('')}>×</button>
          </div>
        )}
        {data && source?.profile && (
          <>
            <header className="mapping-header">
              <div>
                <p className="breadcrumbs">
                  <a href={`/projects/${data.project.id}`}>{data.project.name}</a> /{' '}
                  <a href={`/adapters/${adapterId}/setup`}>{data.adapter.name}</a> / Mapping Studio
                </p>
                <h1>Mapping Studio</h1>
                <p>
                  {source.filename} → {data.target?.name}
                </p>
              </div>
              <div className="mapping-actions">
                <button onClick={undo} disabled={!past.length} aria-label="Undo mapping change">
                  ↶ Undo
                </button>
                <button onClick={redo} disabled={!future.length} aria-label="Redo mapping change">
                  ↷ Redo
                </button>
                <span>{savedAt ? `Saved ${savedAt}` : 'Draft saved locally'}</span>
                <button
                  className="button primary"
                  onClick={() => void generate()}
                  disabled={Boolean(busy)}
                >
                  {busy || 'Run deterministic matcher'}
                </button>
              </div>
            </header>
            <section className="coverage-rail" aria-label="Mapping coverage">
              <div>
                <span>Target coverage</span>
                <strong>
                  {mappedTargets.size}/{targetFields.length}
                </strong>
                <i>
                  <i
                    style={{
                      width: `${targetFields.length ? (mappedTargets.size / targetFields.length) * 100 : 0}%`,
                    }}
                  />
                </i>
              </div>
              <div className={unresolvedRequired.length ? 'attention' : ''}>
                <span>Required unresolved</span>
                <strong>{unresolvedRequired.length}</strong>
                <small>must approve</small>
              </div>
              <div>
                <span>Clarifications</span>
                <strong>{clarificationCount}</strong>
                <small>semantic review</small>
              </div>
              <div>
                <span>Risks</span>
                <strong>{riskCount}</strong>
                <small>type · loss · evidence</small>
              </div>
              <div>
                <span>Tests</span>
                <strong>—</strong>
                <small>configured in next step</small>
              </div>
            </section>
            <section className="studio-grid">
              <div className="schema-column">
                <header>
                  <div>
                    <span className="eyebrow">Source fields</span>
                    <strong>{source.profile.fieldCount}</strong>
                  </div>
                  <input
                    aria-label="Search source fields"
                    placeholder="Search source…"
                    value={sourceQuery}
                    onChange={(event) => setSourceQuery(event.target.value)}
                  />
                </header>
                <div
                  ref={sourceScroll}
                  className="virtual-field-list"
                  role="listbox"
                  aria-label="Source fields"
                  aria-multiselectable="true"
                >
                  <div style={{ height: sourceVirtual.getTotalSize(), position: 'relative' }}>
                    {sourceVirtual.getVirtualItems().map((row) => {
                      const field = sourceFields[row.index]!;
                      const chosen = selectedSources.includes(field.name);
                      const ignoredField = ignored.some((item) => item.name === field.name);
                      return (
                        <button
                          key={row.key}
                          style={{ height: row.size, transform: `translateY(${row.start}px)` }}
                          className={`virtual-field ${chosen ? 'selected' : ''} ${ignoredField ? 'ignored' : ''}`}
                          role="option"
                          aria-selected={chosen}
                          onClick={(event) =>
                            setSelectedSources((items) =>
                              event.metaKey || event.ctrlKey
                                ? items.includes(field.name)
                                  ? items.filter((name) => name !== field.name)
                                  : [...items, field.name]
                                : [field.name],
                            )
                          }
                        >
                          <span>
                            <strong>{field.name}</strong>
                            <small>
                              {field.maskedSamples.slice(0, 2).map(String).join(' · ') ||
                                'No samples'}
                            </small>
                          </span>
                          <code>{field.inferredType}</code>
                          <span className="signals">
                            {field.candidateIdentifier && <b>ID</b>}
                            {field.sensitiveKinds.map((kind) => (
                              <b className="private" key={kind}>
                                {kind}
                              </b>
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="mapping-lane">
                <header>
                  <span className="eyebrow">Connector layer</span>
                  <strong>{mappings.length} decisions</strong>
                </header>
                <div className="connector-list">
                  {mappings.length ? (
                    mappings.map((mapping) => (
                      <button
                        key={mapping.id}
                        className={`connector-card ${mapping.status} ${selectedMapping === mapping.id ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedMapping(mapping.id);
                          setSelectedSources(mapping.sources);
                          setSelectedTarget(mapping.target);
                        }}
                      >
                        <svg
                          viewBox="0 0 240 42"
                          role="img"
                          aria-label={`${mapping.sources.join(' plus ')} maps to ${mapping.target}`}
                          preserveAspectRatio="none"
                        >
                          <path d="M0 21 C70 21 70 7 120 7 S170 21 240 21" />
                          <circle cx="4" cy="21" r="3" />
                          <circle cx="236" cy="21" r="3" />
                        </svg>
                        <span>
                          <b>{mapping.sources.join(' + ')}</b>
                          <em>{summary(mapping.transform)}</em>
                          <b>{mapping.target}</b>
                        </span>
                        <footer>
                          <i className={`mapping-state ${mapping.status}`}>
                            {mapping.status.replaceAll('_', ' ')}
                          </i>
                          <strong>
                            {mapping.suggestion
                              ? `${Math.round(mapping.suggestion.combined_confidence * 100)}%`
                              : 'manual'}
                          </strong>
                        </footer>
                      </button>
                    ))
                  ) : (
                    <div className="lane-empty">
                      <span>⟿</span>
                      <strong>No mapping decisions yet</strong>
                      <p>Run the matcher or select source and target fields.</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="schema-column target-column">
                <header>
                  <div>
                    <span className="eyebrow">Target fields</span>
                    <strong>{targetFields.length}</strong>
                  </div>
                  <input
                    aria-label="Search target fields"
                    placeholder="Search target…"
                    value={targetQuery}
                    onChange={(event) => setTargetQuery(event.target.value)}
                  />
                </header>
                <div
                  ref={targetScroll}
                  className="virtual-field-list"
                  role="listbox"
                  aria-label="Target fields"
                >
                  <div style={{ height: targetVirtual.getTotalSize(), position: 'relative' }}>
                    {targetVirtual.getVirtualItems().map((row) => {
                      const field = targetFields[row.index]!;
                      const mapping = mappings.find((item) => item.target === field.path);
                      return (
                        <button
                          key={row.key}
                          style={{ height: row.size, transform: `translateY(${row.start}px)` }}
                          className={`virtual-field ${selectedTarget === field.path ? 'selected' : ''}`}
                          role="option"
                          aria-selected={selectedTarget === field.path}
                          onClick={() => setSelectedTarget(field.path)}
                        >
                          <span>
                            <strong>
                              {field.path}
                              {field.required && <sup>*</sup>}
                            </strong>
                            <small>
                              {field.description ||
                                field.enum?.slice(0, 3).join(' · ') ||
                                'Target contract field'}
                            </small>
                          </span>
                          <code>{field.type}</code>
                          <i
                            className={`target-dot ${mapping?.status ?? 'unmapped'}`}
                            title={mapping?.status ?? 'unmapped'}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
            <section className="mapping-inspector">
              <div className="decision-builder">
                <p className="eyebrow">Manual decision</p>
                <h2>
                  {selectedSources.length ? selectedSources.join(' + ') : 'Select source'}{' '}
                  <span>→</span> {selectedTarget || 'select target'}
                </h2>
                <div className="decision-actions">
                  <button
                    className="button primary"
                    disabled={!selectedSources.length || !selectedTarget}
                    onClick={createManual}
                  >
                    Create approved mapping
                  </button>
                  <input
                    placeholder="Ignore reason (required for IDs/restricted)"
                    value={ignoreReason}
                    onChange={(event) => setIgnoreReason(event.target.value)}
                  />
                  <button
                    className="button secondary"
                    disabled={selectedSources.length !== 1}
                    onClick={ignoreSelected}
                  >
                    Ignore source field
                  </button>
                </div>
              </div>
              {activeMapping ? (
                <div className="transform-inspector">
                  <div>
                    <p className="eyebrow">Transformation inspector</p>
                    <h2>{activeMapping.target}</h2>
                  </div>
                  <label>
                    Recipe
                    <select
                      aria-label="Transformation recipe"
                      value={summary(activeMapping.transform)}
                      onChange={(event) => useRecipe(event.target.value)}
                    >
                      {[
                        'identity',
                        'trim',
                        'uppercase',
                        'lowercase',
                        'title_case',
                        'coalesce',
                        'concatenate',
                        'currency_to_minor',
                        'parse_date',
                      ].map((recipe) => (
                        <option key={recipe}>{recipe}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Declarative AST
                    <textarea
                      aria-label="Transformation AST"
                      key={JSON.stringify(activeMapping.transform)}
                      defaultValue={JSON.stringify(activeMapping.transform, null, 2)}
                      onBlur={(event) => updateRawTransform(event.target.value)}
                    />
                  </label>
                  <div className="approval-controls">
                    <button onClick={() => patchMapping(activeMapping.id, { status: 'approved' })}>
                      Approve
                    </button>
                    <button onClick={() => patchMapping(activeMapping.id, { status: 'rejected' })}>
                      Reject
                    </button>
                    <label>
                      <input
                        type="checkbox"
                        checked={activeMapping.locked ?? false}
                        disabled={activeMapping.status !== 'approved'}
                        onChange={(event) =>
                          patchMapping(activeMapping.id, { locked: event.target.checked })
                        }
                      />{' '}
                      Lock approved memory
                    </label>
                    <label>
                      Aliases
                      <input
                        aria-label="Mapping memory aliases"
                        defaultValue={activeMapping.aliases?.join(', ') ?? ''}
                        onBlur={(event) =>
                          patchMapping(activeMapping.id, {
                            aliases: event.target.value
                              .split(',')
                              .map((item) => item.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </label>
                  </div>
                  <dl>
                    <div>
                      <dt>Reversibility</dt>
                      <dd>{activeMapping.reversible}</dd>
                    </div>
                    <div>
                      <dt>Lossy</dt>
                      <dd>{activeMapping.lossy ? 'yes — review' : 'no'}</dd>
                    </div>
                    <div>
                      <dt>Evidence</dt>
                      <dd>{activeMapping.suggestion?.evidence.join(' · ') || 'manual decision'}</dd>
                    </div>
                    <div>
                      <dt>Risks</dt>
                      <dd>{activeMapping.suggestion?.risks.join(' · ') || 'none recorded'}</dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <div className="inspector-empty compact">
                  <strong>Select a connector</strong>
                  <p>Edit its deterministic transformation, evidence, and approval state.</p>
                </div>
              )}
            </section>
            <details className="issue-drawer" open>
              <summary>
                Issue drawer <span>{issueCount} open</span>
              </summary>
              <div>
                <section>
                  <strong>Unresolved required targets</strong>
                  {unresolvedRequired.slice(0, 8).map((field) => (
                    <button key={field.path} onClick={() => setSelectedTarget(field.path)}>
                      {field.path}
                    </button>
                  ))}
                  {!unresolvedRequired.length && <p>All required targets are approved.</p>}
                </section>
                <section>
                  <strong>Clarification and risk</strong>
                  {mappings
                    .filter(
                      (item) =>
                        item.status === 'needs_clarification' ||
                        item.status === 'invalid' ||
                        item.lossy,
                    )
                    .slice(0, 8)
                    .map((item) => (
                      <button key={item.id} onClick={() => setSelectedMapping(item.id)}>
                        {item.target} · {item.status.replaceAll('_', ' ')}
                      </button>
                    ))}
                  {!clarificationCount && !riskCount && <p>No active semantic risks.</p>}
                </section>
                <section>
                  <strong>Ignored source fields</strong>
                  {ignored.map((item) => (
                    <button
                      key={item.name}
                      onClick={() =>
                        apply({
                          mappings,
                          ignored: ignored.filter((entry) => entry.name !== item.name),
                        })
                      }
                    >
                      {item.name} · restore
                    </button>
                  ))}
                  {!ignored.length && <p>No source fields intentionally ignored.</p>}
                </section>
              </div>
            </details>
          </>
        )}
      </section>
    </main>
  );
}

function summary(transform: TransformNode): string {
  return typeof transform.op === 'string' ? transform.op : 'identity';
}
