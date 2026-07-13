'use client';

import { use, useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { MessageResponse } from '@/components/ai-elements/message';
import { api, type Adapter, type Project, type Source, type TargetField } from '../../../lib/api';
import { WorkspaceNav } from '../../../workspace-nav';
import { startAIAnalysisPolling } from './ai-task-polling';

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
type AIProvider = {
  id: string;
  provider: string;
  model: string;
  endpointHost: string;
  secretStatus: string;
};
type PrivacyPreview = {
  provider: string;
  model: string;
  endpointHost: string;
  fields: Array<{
    name: string;
    type: string;
    description?: string;
    nullRate: number;
    uniqueRate: number;
    patterns: string[];
    samples: unknown[];
    masked: boolean;
  }>;
  excluded: Array<{ name: string; reason: string }>;
  targetFields: Array<{ path: string; type: string; required: boolean; description?: string }>;
  outboundPayload: Record<string, unknown>;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCost?: number;
  contextFingerprint: string;
  retentionWarning: string;
  rawValuesIncluded: false;
};
type AIResult = {
  proposals: Mapping[];
  clarifications: Array<{ id: string; question: string; targets: string[]; sources: string[] }>;
  provenance: Record<string, unknown>;
  usage: { inputTokens: number; outputTokens: number };
};
type AIAnalysisTask = {
  id: string;
  status: 'queued' | 'preparing_context' | 'analyzing' | 'retrying' | 'completed' | 'failed' | 'cancelled';
  stage: string;
  attemptCount: number;
  retryAt: string | null;
  failure: { code: string; message: string } | null;
  result: AIResult | null;
  traceId: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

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
  const [providers, setProviders] = useState<AIProvider[]>([]);
  const [providerConfigId, setProviderConfigId] = useState('');
  const [privacyPreview, setPrivacyPreview] = useState<PrivacyPreview | null>(null);
  const [privacyPreviewOpen, setPrivacyPreviewOpen] = useState(false);
  const [excludedFields, setExcludedFields] = useState<string[]>([]);
  const [excludedSamples, setExcludedSamples] = useState<Record<string, number[]>>({});
  const [previewStale, setPreviewStale] = useState(false);
  const [aiResult, setAIResult] = useState<AIResult | null>(null);
  const [aiTask, setAITask] = useState<AIAnalysisTask | null>(null);
  const [elapsedNow, setElapsedNow] = useState(() => Date.now());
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
  useEffect(() => {
    void api<AIProvider[]>('/api/v1/ai/providers')
      .then((items) => {
        setProviders(items);
        setProviderConfigId((current) => current || items[0]?.id || '');
      })
      .catch(() => setProviders([]));
  }, []);
  const aiTaskActive = Boolean(
    aiTask && ['queued', 'preparing_context', 'analyzing', 'retrying'].includes(aiTask.status),
  );
  useEffect(() => {
    if (!aiTask || !aiTaskActive) return;
    const taskId = aiTask.id;
    return startAIAnalysisPolling({
      load: () => api<AIAnalysisTask>(`/api/v1/ai/tasks/${taskId}`),
      isActive: (task) =>
        ['queued', 'preparing_context', 'analyzing', 'retrying'].includes(task.status),
      onUpdate: (next) => {
        setAITask(next);
        if (next.status === 'completed' && next.result) setAIResult(next.result);
        if (next.status === 'failed' && next.failure) setError(next.failure.message);
        if (next.status === 'cancelled') setError('AI analysis was cancelled.');
      },
      onError: (reason) =>
        setError(reason instanceof Error ? reason.message : 'AI analysis status could not be loaded.'),
    });
  }, [aiTask?.id, aiTaskActive]);
  useEffect(() => {
    if (!aiTaskActive) return;
    setElapsedNow(Date.now());
    const interval = window.setInterval(() => setElapsedNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [aiTaskActive]);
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
  async function reviewAIContext(nextFields = excludedFields, nextSamples = excludedSamples) {
    if (!providerConfigId) return;
    setBusy('Preparing Privacy Preview…');
    setError('');
    try {
      const result = await api<{ preview: PrivacyPreview }>(
        `/api/v1/adapters/${adapterId}/suggestions/ai/preview`,
        {
          method: 'POST',
          body: JSON.stringify({
            providerConfigId,
            excludedFields: nextFields,
            excludedSamples: nextSamples,
          }),
        },
      );
      setPrivacyPreview(result.preview);
      setPrivacyPreviewOpen(true);
      setPreviewStale(false);
      setAIResult(null);
      setAITask(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Privacy Preview failed.');
    } finally {
      setBusy('');
    }
  }
  function removeField(name: string) {
    setExcludedFields((items) => [...new Set([...items, name])]);
    setPreviewStale(true);
  }
  function removeSample(name: string, index: number) {
    const alreadyRemoved = new Set(excludedSamples[name] ?? []);
    const originalIndex =
      source?.profile?.fields
        .find((field) => field.name === name)
        ?.maskedSamples.map((_, itemIndex) => itemIndex)
        .filter((itemIndex) => !alreadyRemoved.has(itemIndex))[index] ?? index;
    setExcludedSamples((items) => ({
      ...items,
      [name]: [...new Set([...(items[name] ?? []), originalIndex])],
    }));
    setPreviewStale(true);
  }
  async function runAI() {
    if (!privacyPreview || previewStale || aiTaskActive) return;
    setBusy('Submitting AI analysis…');
    setError('');
    try {
      const result = await api<{ taskId: string }>(`/api/v1/adapters/${adapterId}/suggestions/ai/run`, {
        method: 'POST',
        body: JSON.stringify({
          providerConfigId,
          previewFingerprint: privacyPreview.contextFingerprint,
          excludedFields,
          excludedSamples,
        }),
      });
      setAITask({
        id: result.taskId,
        status: 'queued',
        stage: 'queued',
        attemptCount: 0,
        retryAt: null,
        failure: null,
        result: null,
        traceId: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        completedAt: null,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Provider request failed.');
    } finally {
      setBusy('');
    }
  }
  async function cancelAI() {
    if (!aiTaskActive || !aiTask) return;
    try {
      const result = await api<{ id: string; status: AIAnalysisTask['status']; stage: string }>(
        `/api/v1/ai/tasks/${aiTask.id}/cancel`,
        { method: 'POST' },
      );
      setAITask((current) =>
        current ? { ...current, status: result.status, stage: result.stage } : current,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'AI analysis could not be cancelled.');
    }
  }
  function addAIProposals() {
    if (!aiResult) return;
    const protectedTargets = new Set(
      mappings
        .filter((item) => item.status === 'approved' || item.locked)
        .map((item) => item.target),
    );
    const proposals = aiResult.proposals.filter((item) => !protectedTargets.has(item.target));
    apply({
      mappings: [
        ...mappings.filter(
          (item) =>
            protectedTargets.has(item.target) ||
            !proposals.some((proposal) => proposal.target === item.target),
        ),
        ...proposals.map(
          (item) =>
            ({
              ...item,
              status: item.status === 'approved' ? 'suggested' : item.status,
            }) as Mapping,
        ),
      ],
      ignored,
    });
    setPrivacyPreview(null);
    setAIResult(null);
    setAITask(null);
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
                {busy && (
                  <span className="mapping-operation" role="status" aria-live="polite">
                    <i aria-hidden="true" /> {busy}
                  </span>
                )}
                {aiTask && (
                  <span className="ai-task-status" role="status" aria-live="polite">
                    {aiTaskActive && <i aria-hidden="true" />}
                    {analysisTaskLabel(aiTask.status)} · {formatElapsed(aiTask.createdAt, elapsedNow)} · attempt{' '}
                    {Math.max(aiTask.attemptCount, 1)}
                  </span>
                )}
                <button
                  className="button primary"
                  onClick={() => void generate()}
                  disabled={Boolean(busy)}
                >
                  {busy ? (
                    <>
                      <i className="button-spinner" aria-hidden="true" /> {busy}
                    </>
                  ) : (
                    'Run deterministic matcher'
                  )}
                </button>
                {providers.length ? (
                  <button
                    className="button ai-button"
                    onClick={() => {
                      if (aiTaskActive && privacyPreview) setPrivacyPreviewOpen(true);
                      else void reviewAIContext();
                    }}
                    disabled={Boolean(busy)}
                  >
                    {busy || aiTaskActive ? (
                      <>
                        <i className="button-spinner" aria-hidden="true" />{' '}
                        {busy || 'View AI progress'}
                      </>
                    ) : (
                      '✦ Improve with AI'
                    )}
                  </button>
                ) : (
                  <a className="button secondary" href="/settings">
                    Configure AI provider
                  </a>
                )}
                <a className="button secondary" href={`/adapters/${adapterId}/quality`}>
                  Preview & validate →
                </a>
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
                      <dd>
                        {activeMapping.suggestion
                          ? activeMapping.suggestion.evidence.map((item) => (
                              <MessageResponse key={item}>{item}</MessageResponse>
                            ))
                          : 'manual decision'}
                      </dd>
                    </div>
                    <div>
                      <dt>Risks</dt>
                      <dd>
                        {activeMapping.suggestion?.risks.length
                          ? activeMapping.suggestion.risks.map((item) => (
                              <MessageResponse key={item}>{item}</MessageResponse>
                            ))
                          : 'none recorded'}
                      </dd>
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
            {privacyPreview && privacyPreviewOpen && (
              <div className="modal-backdrop privacy-backdrop" role="presentation">
                <section
                  className="modal privacy-preview-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="privacy-preview-title"
                >
                  <header>
                    <div>
                      <p className="eyebrow">Explicit outbound boundary</p>
                      <h2 id="privacy-preview-title">Privacy Preview</h2>
                      <p>
                        Review the exact context. Nothing is sent until you approve this
                        fingerprint.
                      </p>
                    </div>
                    <button
                      className="modal-close"
                      aria-label="Close Privacy Preview"
                      onClick={() => {
                        setPrivacyPreviewOpen(false);
                      }}
                    >
                      ×
                    </button>
                  </header>
                  <div className="preview-provider-row">
                    <label>
                      Provider
                      <select
                        value={providerConfigId}
                        onChange={(event) => {
                          setProviderConfigId(event.target.value);
                          setPreviewStale(true);
                        }}
                      >
                        {providers.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.provider} · {item.model} · {item.endpointHost}
                          </option>
                        ))}
                      </select>
                    </label>
                    <dl>
                      <div>
                        <dt>Input</dt>
                        <dd>~{privacyPreview.estimatedInputTokens.toLocaleString()} tokens</dd>
                      </div>
                      <div>
                        <dt>Runtime</dt>
                        <dd>Managed automatically</dd>
                      </div>
                      <div>
                        <dt>Cost estimate</dt>
                        <dd>
                          {privacyPreview.estimatedCost === undefined
                            ? 'pricing not configured'
                            : `$${privacyPreview.estimatedCost.toFixed(6)}`}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div className="privacy-warning">
                    <strong>Provider retention warning</strong>
                    <span>{privacyPreview.retentionWarning}</span>
                  </div>
                  {aiTask && !aiResult ? (
                    <section className={`ai-task-panel ${aiTask.status}`}>
                      <div>
                        <p className="eyebrow">AI analysis task</p>
                        <h3 className="ai-task-heading">
                          {aiTaskActive && <i className="button-spinner" aria-hidden="true" />}
                          {analysisTaskLabel(aiTask.status)}
                        </h3>
                        <p>
                          {formatElapsed(aiTask.createdAt, elapsedNow)} elapsed · attempt{' '}
                          {Math.max(aiTask.attemptCount, 1)} of 3
                          {aiTask.retryAt ? ` · retrying after ${new Date(aiTask.retryAt).toLocaleTimeString()}` : ''}
                        </p>
                        {aiTaskActive && (
                          <p className="ai-task-detail">
                            {privacyPreview.provider} · {privacyPreview.model} is comparing{' '}
                            {privacyPreview.fields.length} approved source fields with{' '}
                            {privacyPreview.targetFields.length} target fields. The status refreshes automatically.
                          </p>
                        )}
                        {aiTask.failure && <MessageResponse>{aiTask.failure.message}</MessageResponse>}
                      </div>
                      <div className="ai-task-actions">
                        {aiTaskActive ? (
                          <button className="button secondary" onClick={() => void cancelAI()}>
                            Cancel analysis
                          </button>
                        ) : (
                          <button className="button primary" onClick={() => void runAI()}>
                            Run analysis again
                          </button>
                        )}
                      </div>
                    </section>
                  ) : !aiResult ? (
                    <>
                      <div className="preview-columns">
                        <section>
                          <header>
                            <strong>{privacyPreview.fields.length} source fields included</strong>
                            <span>masked samples only · raw values off</span>
                          </header>
                          <div className="preview-field-list">
                            {privacyPreview.fields.map((field) => (
                              <article key={field.name}>
                                <header>
                                  <div>
                                    <strong>{field.name}</strong>
                                    <code>{field.type}</code>
                                  </div>
                                  <button onClick={() => removeField(field.name)}>
                                    Remove field
                                  </button>
                                </header>
                                {field.description && <p>{field.description}</p>}
                                <small>
                                  {Math.round(field.nullRate * 100)}% null ·{' '}
                                  {Math.round(field.uniqueRate * 100)}% unique ·{' '}
                                  {field.patterns.join(', ') || 'no pattern signal'}
                                </small>
                                <div className="sample-chips">
                                  {field.samples.map((sample, index) => (
                                    <button
                                      key={`${field.name}-${index}`}
                                      onClick={() => removeSample(field.name, index)}
                                      title="Remove this sample"
                                    >
                                      <span>{String(sample)}</span> ×
                                    </button>
                                  ))}
                                  {!field.samples.length && <i>No samples included</i>}
                                </div>
                              </article>
                            ))}
                          </div>
                        </section>
                        <section>
                          <header>
                            <strong>{privacyPreview.excluded.length} fields excluded</strong>
                            <span>policy and user removals</span>
                          </header>
                          <div className="excluded-list">
                            {privacyPreview.excluded.map((field) => (
                              <div key={field.name}>
                                <strong>{field.name}</strong>
                                <span>{field.reason}</span>
                              </div>
                            ))}
                          </div>
                          <details className="raw-payload">
                            <summary>Exact raw outbound JSON</summary>
                            <pre>{JSON.stringify(privacyPreview.outboundPayload, null, 2)}</pre>
                          </details>
                        </section>
                      </div>
                      <footer className="preview-actions">
                        <span className={previewStale ? 'stale-fingerprint' : 'exact-fingerprint'}>
                          {previewStale
                            ? 'Context changed — refresh required'
                            : `Exact fingerprint ${privacyPreview.contextFingerprint.slice(0, 18)}…`}
                        </span>
                        <button
                          className="button secondary"
                          onClick={() => void reviewAIContext()}
                          disabled={Boolean(busy)}
                        >
                          {busy || 'Refresh exact preview'}
                        </button>
                        <button
                          className="button primary"
                          onClick={() => void runAI()}
                          disabled={Boolean(busy) || previewStale}
                        >
                          {busy || 'Approve and send this context'}
                        </button>
                      </footer>
                    </>
                  ) : (
                    <section className="ai-review">
                      <header>
                        <div>
                          <p className="eyebrow">Provider response validated</p>
                          <h3>{aiResult.proposals.length} proposals require review</h3>
                        </div>
                        <span>
                          {aiTask?.completedAt
                            ? `Validated in ${formatElapsed(aiTask.createdAt, new Date(aiTask.completedAt).getTime())} · `
                            : ''}
                          {aiResult.usage.inputTokens.toLocaleString()} input ·{' '}
                          {aiResult.usage.outputTokens.toLocaleString()} output tokens · Nothing has changed in your draft.
                        </span>
                      </header>
                      {aiResult.clarifications.length > 0 && (
                        <div className="ai-clarifications">
                          <strong>Clarification questions</strong>
                          {aiResult.clarifications.map((item) => (
                            <MessageResponse key={item.id}>{item.question}</MessageResponse>
                          ))}
                        </div>
                      )}
                      <div className="ai-proposal-list">
                        {aiResult.proposals.map((proposal) => (
                          <article key={proposal.id}>
                            <header>
                              <strong>
                                {proposal.sources.join(' + ')} → {proposal.target}
                              </strong>
                              <i className={`mapping-state ${proposal.status}`}>
                                {proposal.status.replaceAll('_', ' ')}
                              </i>
                            </header>
                            <MessageResponse>
                              {proposal.suggestion?.evidence.join('\n\n') ||
                                'No model evidence supplied.'}
                            </MessageResponse>
                            <footer>
                              <span>
                                Combined confidence{' '}
                                {Math.round((proposal.suggestion?.combined_confidence ?? 0) * 100)}%
                              </span>
                              <span>Model contribution capped at 20%</span>
                            </footer>
                          </article>
                        ))}
                      </div>
                      <footer className="preview-actions">
                        <span>This user action adds proposals as unapproved draft decisions.</span>
                        <button className="button primary" onClick={addAIProposals}>
                          Add proposals to draft
                        </button>
                      </footer>
                    </section>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function summary(transform: TransformNode): string {
  return typeof transform.op === 'string' ? transform.op : 'identity';
}

function analysisTaskLabel(status: AIAnalysisTask['status']): string {
  return {
    queued: 'Queued for analysis',
    preparing_context: 'Preparing approved context',
    analyzing: 'Analyzing semantic mappings',
    retrying: 'Retrying provider request',
    completed: 'Analysis complete',
    failed: 'Analysis failed',
    cancelled: 'Analysis cancelled',
  }[status];
}

function formatElapsed(createdAt: string, currentTime = Date.now()): string {
  const seconds = Math.max(0, Math.floor((currentTime - new Date(createdAt).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
