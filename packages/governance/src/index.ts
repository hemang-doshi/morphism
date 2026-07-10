import { createHash } from 'node:crypto';

import type { Contract, JsonValue } from '@morphism/contract';

export type ChangeKind =
  | 'source_schema'
  | 'target_schema'
  | 'mapping'
  | 'transformation'
  | 'validation'
  | 'test'
  | 'approval'
  | 'metadata';
export type ContractChange = {
  kind: ChangeKind;
  path: string;
  change: 'added' | 'removed' | 'changed';
  breaking: boolean;
  summary: string;
};
export type VersionRecommendation = {
  change: 'patch' | 'minor' | 'major';
  version: string;
  reasons: string[];
};

export type DriftField = {
  name: string;
  inferredType: string;
  nullPercentage: number;
  candidateEnum?: boolean;
  candidateIdentifier?: boolean;
  commonValues?: Array<{ value: JsonValue; count: number }>;
};
export type DriftProfile = { fingerprint: string; rowCount: number; fields: DriftField[] };
export type DriftFinding = {
  id: string;
  kind: 'likely_rename' | 'removed' | 'added' | 'type_changed' | 'enum_added' | 'null_rate_shift';
  field: string;
  candidate?: string;
  before?: JsonValue;
  after?: JsonValue;
  blocking: boolean;
  summary: string;
};

export type ClarificationItem = {
  id: string;
  question: string;
  reason: string;
  mappingRuleId?: string;
  responseSchema: { type: 'string' | 'number' | 'boolean'; enum?: JsonValue[] };
  context: Record<string, JsonValue>;
  sensitivity: 'public' | 'internal' | 'restricted';
};
export type ClarificationAnswer = {
  id: string;
  answer: JsonValue;
  authorLabel: string;
  answeredAt: string;
};

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right, 'en'))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export function contractChecksum(contract: unknown): string {
  return `sha256:${createHash('sha256').update(canonicalJson(contract)).digest('hex')}`;
}

export function diffContracts(previous: Contract | null, current: Contract): ContractChange[] {
  if (!previous)
    return [
      {
        kind: 'metadata',
        path: '$',
        change: 'added',
        breaking: false,
        summary: 'Initial contract publication.',
      },
    ];
  const changes: ContractChange[] = [];
  compare(changes, 'source_schema', 'source', previous.source, current.source, true);
  compare(changes, 'target_schema', 'target', previous.target, current.target, true);
  const beforeMappings = new Map(previous.mappings.map((item) => [item.id, item]));
  const afterMappings = new Map(current.mappings.map((item) => [item.id, item]));
  for (const mappingId of new Set([...beforeMappings.keys(), ...afterMappings.keys()])) {
    const before = beforeMappings.get(mappingId);
    const after = afterMappings.get(mappingId);
    if (!before || !after) {
      changes.push({
        kind: 'mapping',
        path: `mappings.${mappingId}`,
        change: before ? 'removed' : 'added',
        breaking: Boolean(before),
        summary: `Mapping ${mappingId} was ${before ? 'removed' : 'added'}.`,
      });
      continue;
    }
    compare(
      changes,
      'mapping',
      `mappings.${mappingId}.binding`,
      { target: before.target, sources: before.sources, status: before.status },
      { target: after.target, sources: after.sources, status: after.status },
      before.target !== after.target ||
        before.sources.some((field) => !after.sources.includes(field)),
    );
    compare(
      changes,
      'transformation',
      `mappings.${mappingId}.transform`,
      before.transform,
      after.transform,
      before.target !== after.target,
    );
  }
  compare(changes, 'validation', 'validations', previous.validations, current.validations, false);
  compare(changes, 'test', 'tests', previous.tests, current.tests, false);
  compare(changes, 'approval', 'approvals', previous.approvals, current.approvals, false);
  compare(changes, 'metadata', 'metadata', previous.metadata, current.metadata, false);
  return changes;
}

export function recommendVersion(
  latestVersion: string | null,
  changes: ContractChange[],
): VersionRecommendation {
  if (!latestVersion)
    return { change: 'major', version: '1.0.0', reasons: ['Initial stable publication.'] };
  const change = changes.some((item) => item.breaking)
    ? 'major'
    : changes.some((item) =>
          ['source_schema', 'target_schema', 'mapping', 'transformation'].includes(item.kind),
        )
      ? 'minor'
      : 'patch';
  const parsed = /^(\d+)\.(\d+)\.(\d+)$/.exec(latestVersion);
  if (!parsed) throw new Error(`Invalid semantic version: ${latestVersion}`);
  const major = Number(parsed[1]);
  const minor = Number(parsed[2]);
  const patch = Number(parsed[3]);
  const version =
    change === 'major'
      ? `${major + 1}.0.0`
      : change === 'minor'
        ? `${major}.${minor + 1}.0`
        : `${major}.${minor}.${patch + 1}`;
  return {
    change,
    version,
    reasons: changes.length
      ? changes.slice(0, 8).map((item) => item.summary)
      : ['No semantic changes detected; publication metadata changes require a patch.'],
  };
}

export function detectDrift(
  previous: DriftProfile,
  current: DriftProfile,
  mappedFields: string[],
): { findings: DriftFinding[]; blocking: boolean } {
  const findings: DriftFinding[] = [];
  const mapped = new Set(mappedFields);
  const before = new Map(previous.fields.map((field) => [field.name, field]));
  const after = new Map(current.fields.map((field) => [field.name, field]));
  const removed = previous.fields.filter((field) => !after.has(field.name));
  const added = current.fields.filter((field) => !before.has(field.name));
  const consumedAdded = new Set<string>();
  for (const field of removed) {
    const candidate = added
      .filter((item) => !consumedAdded.has(item.name) && item.inferredType === field.inferredType)
      .map((item) => ({ item, score: renameScore(field, item) }))
      .sort(
        (left, right) => right.score - left.score || left.item.name.localeCompare(right.item.name),
      )[0];
    if (candidate && candidate.score >= 0.3) {
      consumedAdded.add(candidate.item.name);
      findings.push({
        id: `rename:${field.name}:${candidate.item.name}`,
        kind: 'likely_rename',
        field: field.name,
        candidate: candidate.item.name,
        before: field.name,
        after: candidate.item.name,
        blocking: mapped.has(field.name),
        summary: `${field.name} may have been renamed to ${candidate.item.name}; review is required.`,
      });
    } else {
      findings.push({
        id: `removed:${field.name}`,
        kind: 'removed',
        field: field.name,
        before: field.name,
        blocking: mapped.has(field.name),
        summary: `${field.name} was removed${mapped.has(field.name) ? ' and is mapped' : ''}.`,
      });
    }
  }
  for (const field of added.filter((item) => !consumedAdded.has(item.name)))
    findings.push({
      id: `added:${field.name}`,
      kind: 'added',
      field: field.name,
      after: field.name,
      blocking: false,
      summary: `${field.name} was added.`,
    });
  for (const [name, oldField] of before) {
    const newField = after.get(name);
    if (!newField) continue;
    if (oldField.inferredType !== newField.inferredType)
      findings.push({
        id: `type:${name}`,
        kind: 'type_changed',
        field: name,
        before: oldField.inferredType,
        after: newField.inferredType,
        blocking: mapped.has(name),
        summary: `${name} changed type from ${oldField.inferredType} to ${newField.inferredType}.`,
      });
    const oldValues = new Set(
      (oldField.commonValues ?? []).map((item) => canonicalJson(item.value)),
    );
    const addedValues = (newField.commonValues ?? [])
      .map((item) => item.value)
      .filter((value) => !oldValues.has(canonicalJson(value)));
    if (oldField.candidateEnum && newField.candidateEnum && addedValues.length)
      findings.push({
        id: `enum:${name}`,
        kind: 'enum_added',
        field: name,
        before: [...oldValues],
        after: addedValues,
        blocking: mapped.has(name),
        summary: `${name} contains ${addedValues.length} new enum value${addedValues.length === 1 ? '' : 's'}.`,
      });
    if (Math.abs(oldField.nullPercentage - newField.nullPercentage) >= 0.2)
      findings.push({
        id: `null:${name}`,
        kind: 'null_rate_shift',
        field: name,
        before: oldField.nullPercentage,
        after: newField.nullPercentage,
        blocking: mapped.has(name),
        summary: `${name} null rate changed from ${percent(oldField.nullPercentage)} to ${percent(newField.nullPercentage)}.`,
      });
  }
  return { findings, blocking: findings.some((item) => item.blocking) };
}

export function exportClarificationPacket(
  title: string,
  items: ClarificationItem[],
  format: 'json' | 'markdown' | 'html',
): string {
  if (format === 'json') return JSON.stringify({ version: 1, title, items }, null, 2);
  if (format === 'markdown')
    return [
      `# ${title}`,
      '',
      ...items.flatMap((item, index) => [
        `## ${index + 1}. ${item.question}`,
        '',
        `- ID: \`${item.id}\``,
        `- Reason: ${item.reason}`,
        `- Response: ${item.responseSchema.enum?.join(' / ') ?? item.responseSchema.type}`,
        `- Sensitivity: ${item.sensitivity}`,
        '',
        'Answer:',
        '',
      ]),
    ].join('\n');
  const safe = JSON.stringify({ version: 1, title, items }).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title><style>body{font:16px system-ui;max-width:760px;margin:40px auto;padding:0 20px;color:#18201c}fieldset{margin:20px 0;padding:18px;border:1px solid #9aa79f;border-radius:12px}label{display:block;font-weight:650;margin-bottom:8px}input,select{box-sizing:border-box;width:100%;padding:10px}button{padding:11px 16px;background:#1f6045;color:white;border:0;border-radius:8px}</style><main><h1>${escapeHtml(title)}</h1><p>Complete this packet offline. No response is sent automatically.</p><form id="packet"></form><button id="export" type="button">Export answers as JSON</button></main><script>const packet=${safe};const form=document.querySelector('#packet');for(const item of packet.items){const field=document.createElement('fieldset');const label=document.createElement('label');label.textContent=item.question;const help=document.createElement('p');help.textContent=item.reason;let input;if(item.responseSchema.enum){input=document.createElement('select');for(const value of item.responseSchema.enum){const option=document.createElement('option');option.value=JSON.stringify(value);option.textContent=String(value);input.append(option)}}else{input=document.createElement('input');input.type=item.responseSchema.type==='number'?'number':item.responseSchema.type==='boolean'?'checkbox':'text'}input.dataset.id=item.id;field.append(label,help,input);form.append(field)}document.querySelector('#export').addEventListener('click',()=>{const author=prompt('Your name or label')||'External respondent';const answeredAt=new Date().toISOString();const answers=[...form.querySelectorAll('[data-id]')].map(input=>({id:input.dataset.id,answer:input.type==='checkbox'?input.checked:input.tagName==='SELECT'?JSON.parse(input.value):input.type==='number'?Number(input.value):input.value,authorLabel:author,answeredAt}));const blob=new Blob([JSON.stringify({version:1,answers},null,2)],{type:'application/json'});const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='morphism-clarification-answers.json';link.click();URL.revokeObjectURL(link.href)})</script></html>`;
}

export function validateClarificationAnswers(
  items: ClarificationItem[],
  input: unknown,
): ClarificationAnswer[] {
  if (
    !input ||
    typeof input !== 'object' ||
    !Array.isArray((input as { answers?: unknown }).answers)
  )
    throw new Error('Clarification response must contain an answers array.');
  const byId = new Map(items.map((item) => [item.id, item]));
  return (input as { answers: unknown[] }).answers.map((entry) => {
    if (!entry || typeof entry !== 'object') throw new Error('Invalid clarification answer.');
    const value = entry as Partial<ClarificationAnswer>;
    const item = value.id ? byId.get(value.id) : undefined;
    if (!item) throw new Error(`Unknown clarification item: ${String(value.id)}`);
    if (!value.authorLabel || !value.answeredAt) throw new Error('Answer evidence is incomplete.');
    const type = typeof value.answer;
    if (type !== item.responseSchema.type || (type === 'number' && !Number.isFinite(value.answer)))
      throw new Error(`Answer for ${item.id} must be ${item.responseSchema.type}.`);
    if (
      item.responseSchema.enum &&
      !item.responseSchema.enum.some(
        (allowed) => canonicalJson(allowed) === canonicalJson(value.answer),
      )
    )
      throw new Error(`Answer for ${item.id} is outside the allowed values.`);
    return value as ClarificationAnswer;
  });
}

function compare(
  changes: ContractChange[],
  kind: ChangeKind,
  path: string,
  before: unknown,
  after: unknown,
  breaking: boolean,
): void {
  if (canonicalJson(before) === canonicalJson(after)) return;
  changes.push({ kind, path, change: 'changed', breaking, summary: `${path} changed.` });
}

function renameScore(left: DriftField, right: DriftField): number {
  const leftTokens = new Set(
    left.name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  const rightTokens = new Set(
    right.name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  const intersection = [...leftTokens].filter((item) => rightTokens.has(item)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  const tokenScore = union ? intersection / union : 0;
  const shapeScore =
    Number(Boolean(left.candidateIdentifier) === Boolean(right.candidateIdentifier)) * 0.15 +
    Number(Boolean(left.candidateEnum) === Boolean(right.candidateEnum)) * 0.1;
  return tokenScore * 0.75 + shapeScore;
}

function percent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
