import { mappingSchema, type TransformNode } from '@morphism/contract';
import {
  createIntegration,
  getAdapter,
  getContractVersion,
  getIntegrationCreationDraft,
  getIntegrationOperationalFacts,
  getIntegrationRecord,
  getAIAnalysisTask,
  listAICalls,
  listAIProviderConfigs,
  listAuditEvents,
  listClarifications,
  listContractVersions,
  listExecutions,
  listIntegrationRecords,
  listIntegrationPresentationSnapshots,
  listIntegrationRules,
  listIntegrationVerificationRuns,
  openDatabase,
  saveClarificationAnswers,
  saveMappingDraft,
  type AIProviderConfigRecord,
  type AIAnalysisTaskRecord,
  type IntegrationRecord,
} from '@morphism/database';
import {
  deriveIntegrationReadiness,
  hasSubstantiveContractChanges,
  integrationActivityItemSchema,
  integrationCapabilitiesSchema,
  integrationCreationDraftSchema,
  integrationDecisionSchema,
  integrationDecisionStateSchema,
  decisionResolutionResultSchema,
  integrationDetailSchema,
  integrationReadinessSchema,
  integrationSummarySchema,
  onboardingStatusSchema,
  type IntegrationActivityItem,
  type IntegrationCapabilities,
  type IntegrationDecision,
  type DecisionResolution,
  type DecisionResolutionResult,
  type IntegrationDetail,
  type IntegrationReadiness,
  type IntegrationSummary,
  type OnboardingStatus,
} from '@morphism/domain';
import {
  contractChecksum,
  validateClarificationAnswers,
  type ClarificationItem,
} from '@morphism/governance';
import { importJsonSchema } from '@morphism/schema';

import { sanitizeClarificationForBrowser } from './privacy.js';

export const integrationCapabilities: IntegrationCapabilities =
  integrationCapabilitiesSchema.parse({
    contracts: [
      {
        kind: 'file',
        direction: 'source',
        status: 'available',
        inputMethods: ['csv', 'tsv', 'xlsx', 'json', 'ndjson'],
        requiresConnection: false,
        recommendedRank: 1,
        description: 'Import a local structured data file.',
      },
      {
        kind: 'sample_json',
        direction: 'both',
        status: 'available',
        inputMethods: ['paste'],
        requiresConnection: false,
        recommendedRank: 2,
        description: 'Infer a contract from representative JSON.',
      },
      {
        kind: 'json_schema',
        direction: 'destination',
        status: 'available',
        inputMethods: ['paste', 'visual_builder'],
        requiresConnection: false,
        recommendedRank: 1,
        description: 'Import or construct a destination JSON Schema.',
      },
      ...(['openapi', 'postman', 'documentation', 'live_api', 'database_schema'] as const).map(
        (kind, index) => ({
          kind,
          direction: 'both' as const,
          status: 'unavailable' as const,
          inputMethods: [],
          requiresConnection: kind === 'live_api' || kind === 'database_schema',
          recommendedRank: 20 + index,
          description: 'This contract method is not available in the local V1 capability set.',
        }),
      ),
      {
        kind: 'generated_code',
        direction: 'destination',
        status: 'available',
        inputMethods: ['typescript_package'],
        requiresConnection: false,
        recommendedRank: 10,
        description: 'Download the approved TypeScript Integration package.',
      },
    ],
    githubPullRequest: false,
    liveVerification: false,
    packageDownload: true,
  });

export function onboardingStatus(
  currentProviderRevision: (record: AIProviderConfigRecord) => string | undefined,
): OnboardingStatus {
  const providers = listAIProviderConfigs();
  const calls = listAICalls();
  const verifiedRevisions = new Set(
    calls
      .filter((call) => call.task === 'connection_test' && call.status === 'received')
      .flatMap((call) => {
        const metadata = JSON.parse(String(call.metadata_json)) as Record<string, unknown>;
        return typeof metadata.providerConfigRevision === 'string'
          ? [`${String(call.provider_config_id)}:${metadata.providerConfigRevision}`]
          : [];
      }),
  );
  const providerConfigured = providers.some(
    (provider) => {
      const revision = currentProviderRevision(provider);
      return Boolean(revision && verifiedRevisions.has(`${provider.id}:${revision}`));
    },
  );
  const integrations = listIntegrationRecords(true);
  const hasRecoverableCreationDraft = integrations.some((integration) => {
    const draft = getIntegrationCreationDraft(integration.id);
    return Boolean(draft && !draft.completedAt);
  });
  return onboardingStatusSchema.parse({
    providerConfigured,
    providerCount: providers.length,
    integrationCount: integrations.length,
    hasRecoverableCreationDraft,
    nextRoute: !providerConfigured
      ? '/onboarding/provider'
      : integrations.length === 0
        ? '/integrations/new'
        : '/integrations',
  });
}

type IntegrationWorkspace = NonNullable<ReturnType<typeof getAdapter>>;
type DecisionContext = {
  draft: unknown;
  target: unknown;
  sourceNames: string[];
  validateMappings: boolean;
};

const manualMappingOperations = [
  'identity',
  'trim',
  'uppercase',
  'lowercase',
  'title_case',
  'cast_string',
  'cast_integer',
  'cast_decimal',
  'cast_boolean',
] as const;

type ManualMappingOperation = (typeof manualMappingOperations)[number];
type ManualMappingAnswer = {
  kind: 'field_mapping';
  source: string;
  operation: ManualMappingOperation;
};

function activeSourceNames(workspace: IntegrationWorkspace): string[] {
  const activeVersion = getContractVersion(workspace.adapter.activeDraftVersionId);
  const source =
    workspace.sources.find((item) => item.id === activeVersion?.sourceArtifactId) ??
    workspace.sources.find((item) => item.status === 'ready' && item.profile);
  const fields =
    source?.profile && typeof source.profile === 'object'
      ? (source.profile as { fields?: unknown }).fields
      : undefined;
  if (!Array.isArray(fields)) return [];
  return [
    ...new Set(
      fields.flatMap((field) => {
        if (!field || typeof field !== 'object') return [];
        const name = (field as { name?: unknown }).name;
        return typeof name === 'string' && name.length > 0 ? [name] : [];
      }),
    ),
  ];
}

function decisionContext(workspace: IntegrationWorkspace): DecisionContext {
  return {
    draft: workspace.draft,
    target: workspace.target,
    sourceNames: activeSourceNames(workspace),
    validateMappings: true,
  };
}

function destinationFieldNames(context: DecisionContext): Set<string> {
  const target =
    context.target && typeof context.target === 'object'
      ? (context.target as { schema_json?: unknown })
      : null;
  if (typeof target?.schema_json !== 'string') return new Set();
  try {
    return new Set(importJsonSchema(JSON.parse(target.schema_json)).fields.map((field) => field.path));
  } catch {
    return new Set();
  }
}

function transformSourceNames(transform: unknown): string[] {
  const names = new Set<string>();
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    const record = value as Record<string, unknown>;
    if (record.op === 'field' && typeof record.name === 'string') names.add(record.name);
    for (const child of Object.values(record)) visit(child);
  };
  visit(transform);
  return [...names];
}

function mappingValidationMessage(
  context: DecisionContext,
  mapping: unknown,
): string | null {
  const parsed = mappingSchema.safeParse(mapping);
  if (!parsed.success) return 'This mapping is incomplete and must be corrected.';
  if (!destinationFieldNames(context).has(parsed.data.target))
    return `Mapping references unknown destination field ${parsed.data.target}.`;
  const knownSources = new Set(context.sourceNames);
  const declaredSources = new Set(parsed.data.sources);
  const transformSources = new Set(transformSourceNames(parsed.data.transform));
  const unknownSource = [...new Set([...declaredSources, ...transformSources])].find(
    (source) => !knownSources.has(source),
  );
  if (unknownSource) return `Mapping references unknown source field ${unknownSource}.`;
  if (
    declaredSources.size !== transformSources.size ||
    [...declaredSources].some((source) => !transformSources.has(source))
  )
    return 'Mapping source fields do not match the closed transform.';
  return null;
}

function parseManualMappingAnswer(value: unknown): ManualMappingAnswer | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.join('|') !== 'kind|operation|source') return undefined;
  if (record.kind !== 'field_mapping') return undefined;
  if (typeof record.source !== 'string' || !record.source || record.source.length > 500)
    return undefined;
  if (
    typeof record.operation !== 'string' ||
    !manualMappingOperations.includes(record.operation as ManualMappingOperation)
  )
    return undefined;
  return {
    kind: 'field_mapping',
    source: record.source,
    operation: record.operation as ManualMappingOperation,
  };
}

function manualTransform(answer: ManualMappingAnswer): TransformNode {
  const input: TransformNode = { op: 'field', name: answer.source };
  if (answer.operation === 'identity') return { op: 'identity', input };
  if (answer.operation.startsWith('cast_'))
    return {
      op: 'cast',
      input,
      to: answer.operation.slice('cast_'.length) as
        | 'string'
        | 'integer'
        | 'decimal'
        | 'boolean',
    };
  return {
    op: answer.operation as 'trim' | 'uppercase' | 'lowercase' | 'title_case',
    input,
  };
}

function materializeManualMapping(
  workspace: IntegrationWorkspace,
  input: { id: string; target: string; answer: unknown },
) {
  const answer = parseManualMappingAnswer(input.answer);
  if (!answer)
    return {
      error:
        'Choose one profiled source field and one supported transformation before saving this mapping.',
    } as const;
  const transform = manualTransform(answer);
  const identity = answer.operation === 'identity';
  const mapping = {
    id: input.id,
    target: input.target,
    sources: [answer.source],
    transform,
    status: 'approved' as const,
    locked: true,
    reversible: identity ? ('full' as const) : ('none' as const),
    lossy: !identity,
  };
  const error = mappingValidationMessage(decisionContext(workspace), mapping);
  return error ? ({ error } as const) : ({ data: mappingSchema.parse(mapping) } as const);
}

function mappingDecisions(
  integrationId: string,
  context: DecisionContext,
): IntegrationDecision[] {
  const draft = context.draft;
  const contract = draft && typeof draft === 'object' ? (draft as Record<string, unknown>) : {};
  const mappings = Array.isArray(contract.mappings) ? contract.mappings : [];
  const availableSources = context.sourceNames;
  return mappings.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const mapping = item as Record<string, unknown>;
    const status = String(mapping.status ?? 'unresolved');
    if (['approved', 'rejected', 'intentionally_ignored', 'deprecated'].includes(status)) return [];
    const id = String(mapping.id ?? mapping.target ?? 'unknown');
    const target = String(mapping.target ?? 'Unresolved target');
    const blocking = ['unresolved', 'unmapped', 'invalid', 'needs_clarification'].includes(status);
    const suggestion =
      mapping.suggestion && typeof mapping.suggestion === 'object'
        ? (mapping.suggestion as Record<string, unknown>)
        : null;
    const suggestionEvidence = Array.isArray(suggestion?.evidence)
      ? suggestion.evidence.map(String)
      : [];
    const suggestionAssumptions = Array.isArray(suggestion?.assumptions)
      ? suggestion.assumptions.map(String)
      : [];
    const suggestionRisks = Array.isArray(suggestion?.risks) ? suggestion.risks.map(String) : [];
    const confidence =
      typeof suggestion?.combined_confidence === 'number'
        ? suggestion.combined_confidence
        : undefined;
    const category =
      status === 'invalid'
        ? 'validation_conflict'
        : ['unresolved', 'unmapped'].includes(status)
          ? 'required_field'
          : suggestionAssumptions.length > 0
            ? 'missing_context'
            : suggestionRisks.some((risk) => /ambig|conflict|disagree|multiple/i.test(risk))
              ? 'business_ambiguity'
              : status === 'needs_clarification'
                ? 'missing_context'
                : 'semantic_conflict';
    const validationIssue = context.validateMappings
      ? mappingValidationMessage(context, mapping)
      : null;
    const canAccept = ['suggested', 'reviewed'].includes(status) && !validationIssue;
    const accept = {
      id: 'accept',
      label: 'Approve current mapping',
      description: 'Approve the schema-validated mapping in the active draft.',
      recommended: status === 'suggested',
    };
    const correct = {
      id: 'correct',
      label: status === 'invalid' ? 'Save corrected mapping' : 'Choose another source',
      description: 'Replace the proposal with a source and a closed transformation.',
      recommended: false,
    };
    return [
      integrationDecisionSchema.parse({
        id: `mapping:${id}`,
        integrationId,
        title: blocking ? `Resolve ${target}` : `Review ${target}`,
        question: `How should Morphism produce ${target}?`,
        category,
        severity: blocking ? 'blocking' : 'warning',
        status: 'open',
        recommendation: status === 'suggested' && canAccept ? accept : null,
        options: [
          ...(canAccept ? [accept] : []),
          correct,
          {
            id: 'defer',
            label: 'Keep unresolved',
            description: 'Leave this decision open and block approval.',
            recommended: false,
          },
        ],
        sourceRefs: availableSources.map((path) => ({ path, label: path })),
        destinationRefs: [{ path: target, label: target }],
        evidence: [
          { label: 'Current mapping status', value: status },
          ...(confidence === undefined
            ? []
            : [
                {
                  label: 'Combined confidence',
                  value: `${Math.round(confidence * 100)}%`,
                },
              ]),
          ...suggestionEvidence.map((value) => ({ label: 'Why Morphism proposed this', value })),
          ...suggestionAssumptions.map((value) => ({ label: 'Assumption requiring review', value })),
          ...suggestionRisks.map((value) => ({ label: 'Reason human review is required', value })),
          ...(validationIssue ? [{ label: 'Validation result', value: validationIssue }] : []),
        ],
        consequences: [
          ...(canAccept
            ? [
                {
                  optionId: 'accept',
                  description: 'The active draft and its safe tests will change.',
                },
              ]
            : []),
          {
            optionId: 'correct',
            description: 'A validated mapping replaces the current proposal in the active draft.',
          },
          { optionId: 'defer', description: 'Version approval remains blocked.' },
        ],
        affectedArtifacts: [{ kind: 'mapping', id }],
        canPromoteToRule: false,
      }),
    ];
  });
}

function requiredJsonSchemaPaths(schema: unknown, prefix = ''): string[] {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return [];
  const record = schema as Record<string, unknown>;
  const required = Array.isArray(record.required) ? record.required.map(String) : [];
  const properties =
    record.properties && typeof record.properties === 'object' && !Array.isArray(record.properties)
      ? (record.properties as Record<string, unknown>)
      : {};
  return required.flatMap((name) => {
    const path = prefix ? `${prefix}.${name}` : name;
    const child = properties[name];
    const nested = requiredJsonSchemaPaths(child, path);
    const childRecord =
      child && typeof child === 'object' && !Array.isArray(child)
        ? (child as Record<string, unknown>)
        : null;
    const isObject = childRecord?.type === 'object' || Boolean(childRecord?.properties);
    return isObject ? nested : [path, ...nested];
  });
}

function requiredTargetDecisions(
  integrationId: string,
  context: DecisionContext,
): IntegrationDecision[] {
  const draft =
    context.draft && typeof context.draft === 'object'
      ? (context.draft as Record<string, unknown>)
      : {};
  const contractTarget =
    draft.target && typeof draft.target === 'object'
      ? (draft.target as Record<string, unknown>)
      : {};
  const contractRequired = Array.isArray(contractTarget.required_fields)
    ? contractTarget.required_fields.map(String)
    : [];
  const targetRow =
    context.target && typeof context.target === 'object'
      ? (context.target as Record<string, unknown>)
      : null;
  let schemaRequired: string[] = [];
  if (typeof targetRow?.schema_json === 'string') {
    try {
      schemaRequired = requiredJsonSchemaPaths(JSON.parse(targetRow.schema_json) as unknown);
    } catch {
      schemaRequired = [];
    }
  }
  const mappings = Array.isArray(draft.mappings) ? draft.mappings : [];
  const availableSources = context.sourceNames;
  const representedTargets = new Set(
    mappings.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const mapping = item as Record<string, unknown>;
      if (['rejected', 'intentionally_ignored', 'deprecated'].includes(String(mapping.status)))
        return [];
      return typeof mapping.target === 'string' ? [mapping.target] : [];
    }),
  );
  return [...new Set([...contractRequired, ...schemaRequired])]
    .filter((target) => target && !representedTargets.has(target))
    .map((target) =>
      integrationDecisionSchema.parse({
        id: `target:${target}`,
        integrationId,
        title: `Map required field ${target}`,
        question: `What source or rule should produce ${target}?`,
        category: 'required_field',
        severity: 'blocking',
        status: 'open',
        recommendation: null,
        options: [
          {
            id: 'map_source',
            label: 'Map a source field',
            description: 'Create a schema-validated mapping in the active draft.',
            recommended: false,
          },
          {
            id: 'defer',
            label: 'Keep unresolved',
            description: 'Leave this required destination field unresolved.',
            recommended: false,
          },
        ],
        sourceRefs: availableSources.map((path) => ({ path, label: path })),
        destinationRefs: [{ path: target, label: target }],
        evidence: [
          {
            label: 'Destination requirement',
            value: 'The destination contract marks this field as required.',
          },
        ],
        consequences: [
          {
            optionId: 'map_source',
            description: 'The active draft receives an audited, schema-validated mapping.',
          },
          {
            optionId: 'defer',
            description: 'Version approval remains blocked until a mapping or rule is added.',
          },
        ],
        affectedArtifacts: [{ kind: 'mapping', id: target }],
        canPromoteToRule: false,
      }),
    );
}

export function integrationDecisions(
  integrationId: string,
  rawDataAccess = true,
): IntegrationDecision[] | undefined {
  const workspace = getAdapter(integrationId);
  if (!workspace) return undefined;
  const context = decisionContext(workspace);
  const openClarifications = listClarifications(workspace.adapter.activeDraftVersionId)
    .map((item) => sanitizeClarificationForBrowser(item, rawDataAccess))
    .filter((item) => item.status === 'open');
  const clarificationTargets = new Set(
    openClarifications.flatMap((item) =>
      Array.isArray(item.context.targets) ? item.context.targets.map(String) : [],
    ),
  );
  const mappingItems = mappingDecisions(integrationId, context).filter(
    (item) => !item.destinationRefs.some((reference) => clarificationTargets.has(reference.path)),
  );
  const requiredTargetItems = requiredTargetDecisions(integrationId, context).filter(
    (item) => !item.destinationRefs.some((reference) => clarificationTargets.has(reference.path)),
  );
  const clarificationItems = openClarifications
    .map((item) =>
      integrationDecisionSchema.parse({
        id: `clarification:${item.id}`,
        integrationId,
        title: 'Missing business context',
        question: item.question,
        category: 'missing_context',
        severity: 'blocking',
        status: 'open',
        recommendation: null,
        options: [
          {
            id: 'answer',
            label: 'Provide context',
            description: 'Answer this clarification in the active draft.',
            recommended: false,
          },
          {
            id: 'defer',
            label: 'Keep unresolved',
            description: 'Leave the clarification open and block approval.',
            recommended: false,
          },
        ],
        sourceRefs: [],
        destinationRefs: [],
        evidence: [{ label: 'Why Morphism is asking', value: item.reason }],
        consequences: [
          { optionId: 'answer', description: 'Affected mappings can be reviewed again.' },
          { optionId: 'defer', description: 'Version approval remains blocked.' },
        ],
        affectedArtifacts: item.mappingRuleId
          ? [{ kind: 'mapping', id: item.mappingRuleId }]
          : [],
        canPromoteToRule: false,
        answerSchema: item.responseSchema,
      }),
    );
  return [...mappingItems, ...requiredTargetItems, ...clarificationItems];
}

function decisionStateChecksum(integrationId: string, draft: unknown): string {
  const integration = getIntegrationRecord(integrationId);
  if (!integration) return contractChecksum(draft);
  const clarifications = listClarifications(integration.activeDraftVersionId).map((item) => ({
    id: item.id,
    status: item.status,
    answeredAt: item.answeredAt,
    answer: item.answer,
  }));
  return contractChecksum({ draft, clarifications });
}

export function integrationDecisionState(integrationId: string, rawDataAccess = true) {
  const workspace = getAdapter(integrationId);
  if (!workspace) return undefined;
  return integrationDecisionStateSchema.parse({
    items: integrationDecisions(integrationId, rawDataAccess) ?? [],
    draftChecksum: decisionStateChecksum(integrationId, workspace.draft),
  });
}

export type DecisionResolutionApplication =
  | { kind: 'not_found' }
  | { kind: 'invalid'; message: string }
  | {
      kind: 'conflict';
      current: { decision: IntegrationDecision | null; draftChecksum: string };
    }
  | { kind: 'success'; value: DecisionResolutionResult };

export function resolveIntegrationDecision(input: {
  integrationId: string;
  decisionId: string;
  resolution: DecisionResolution;
  actorId: string;
}): DecisionResolutionApplication {
  const workspace = getAdapter(input.integrationId);
  if (!workspace) return { kind: 'not_found' };
  const before = integrationDecisionState(input.integrationId)!;
  const currentDecision = before.items.find((item) => item.id === input.decisionId) ?? null;
  if (before.draftChecksum !== input.resolution.expectedDraftChecksum)
    return {
      kind: 'conflict',
      current: { decision: currentDecision, draftChecksum: before.draftChecksum },
    };
  if (!currentDecision) return { kind: 'not_found' };
  if (!currentDecision.options.some((option) => option.id === input.resolution.optionId)) {
    if (
      input.decisionId.startsWith('mapping:') &&
      input.resolution.optionId === 'accept'
    )
      return {
        kind: 'invalid',
        message:
          'The current mapping cannot be approved. Choose a source and transform that validate against the active source and destination contracts.',
      };
    return { kind: 'invalid', message: 'Decision option is not available.' };
  }
  if (input.resolution.promoteToRule)
    return {
      kind: 'invalid',
      message: 'This decision cannot be promoted until a closed rule representation is confirmed.',
    };
  if (input.resolution.optionId === 'defer')
    return {
      kind: 'success',
      value: decisionResolutionResultSchema.parse({
        applied: false,
        decision: currentDecision,
        draftChecksum: before.draftChecksum,
      }),
    };

  const draft = workspace.draft as Record<string, unknown>;
  const mappings = Array.isArray(draft.mappings) ? draft.mappings : [];
  const ignoredSources = Array.isArray(draft.ignoredSources)
    ? (draft.ignoredSources as Array<{ name: string; reason?: string }>)
    : [];
  const persistMappings = (nextMappings: unknown[]) =>
    Boolean(
      saveMappingDraft(
        input.integrationId,
        { mappings: nextMappings, ignoredSources },
        input.actorId,
        {
          activeDraftVersionId: workspace.adapter.activeDraftVersionId,
          expectedDraftChecksum: contractChecksum(workspace.draft),
          expectedDecisionStateChecksum: input.resolution.expectedDraftChecksum,
        },
      ),
    );

  if (input.decisionId.startsWith('mapping:')) {
    const mappingId = input.decisionId.slice('mapping:'.length);
    const index = mappings.findIndex(
      (mapping) =>
        Boolean(mapping && typeof mapping === 'object') &&
        String((mapping as Record<string, unknown>).id) === mappingId,
    );
    if (index < 0) return { kind: 'not_found' };
    const existing = mappings[index] as Record<string, unknown>;
    let updated: unknown;
    if (input.resolution.optionId === 'accept') {
      updated = { ...existing, status: 'approved', locked: true };
      const validationIssue = mappingValidationMessage(decisionContext(workspace), updated);
      if (validationIssue) return { kind: 'invalid', message: validationIssue };
      updated = mappingSchema.parse(updated);
    } else if (input.resolution.optionId === 'correct') {
      const materialized = materializeManualMapping(workspace, {
        id: mappingId,
        target: String(existing.target ?? ''),
        answer: input.resolution.answer,
      });
      if ('error' in materialized) return { kind: 'invalid', message: materialized.error };
      updated = materialized.data;
    } else return { kind: 'invalid', message: 'Mapping decision option is invalid.' };
    const nextMappings = [...mappings];
    nextMappings[index] = updated;
    if (!persistMappings(nextMappings)) return { kind: 'not_found' };
  } else if (input.decisionId.startsWith('target:')) {
    if (input.resolution.optionId !== 'map_source')
      return { kind: 'invalid', message: 'Required target decision option is invalid.' };
    const target = input.decisionId.slice('target:'.length);
    const materialized = materializeManualMapping(workspace, {
      id: `manual:${target}`,
      target,
      answer: input.resolution.answer,
    });
    if ('error' in materialized) return { kind: 'invalid', message: materialized.error };
    const nextMappings = mappings.filter(
      (mapping) =>
        !mapping ||
        typeof mapping !== 'object' ||
        String((mapping as Record<string, unknown>).target) !== target,
    );
    if (!persistMappings([...nextMappings, materialized.data])) return { kind: 'not_found' };
  } else if (input.decisionId.startsWith('clarification:')) {
    if (input.resolution.optionId !== 'answer' || input.resolution.answer === undefined)
      return { kind: 'invalid', message: 'A clarification answer is required.' };
    const clarificationId = input.decisionId.slice('clarification:'.length);
    const clarification = listClarifications(workspace.adapter.activeDraftVersionId).find(
      (item) => item.id === clarificationId && item.status === 'open',
    );
    if (!clarification) return { kind: 'not_found' };
    const item: ClarificationItem = {
      id: clarification.id,
      question: clarification.question,
      reason: clarification.reason,
      ...(clarification.mappingRuleId ? { mappingRuleId: clarification.mappingRuleId } : {}),
      responseSchema: clarification.responseSchema as ClarificationItem['responseSchema'],
      context: clarification.context as ClarificationItem['context'],
      sensitivity: clarification.sensitivity,
    };
    try {
      const answers = validateClarificationAnswers([item], {
        answers: [
          {
            id: clarification.id,
            answer: input.resolution.answer,
            authorLabel: input.actorId,
            answeredAt: new Date().toISOString(),
          },
        ],
      });
      saveClarificationAnswers(
        workspace.adapter.activeDraftVersionId,
        answers,
        input.actorId,
        { expectedDecisionStateChecksum: input.resolution.expectedDraftChecksum },
      );
    } catch (error) {
      return {
        kind: 'invalid',
        message: error instanceof Error ? error.message : 'Clarification answer is invalid.',
      };
    }
  } else return { kind: 'not_found' };

  const after = integrationDecisionState(input.integrationId)!;
  return {
    kind: 'success',
    value: decisionResolutionResultSchema.parse({
      applied: true,
      decision: after.items.find((item) => item.id === input.decisionId) ?? null,
      draftChecksum: after.draftChecksum,
    }),
  };
}

export function integrationReadiness(integrationId: string): IntegrationReadiness | undefined {
  const record = getIntegrationRecord(integrationId);
  const workspace = getAdapter(integrationId);
  if (!record || !workspace) return undefined;
  const decisions = integrationDecisions(integrationId) ?? [];
  const facts = getIntegrationOperationalFacts(integrationId);
  const versions = listContractVersions(integrationId);
  const approved = versions.find((version) => version.status === 'published');
  const active = versions.find((version) => version.id === record.activeDraftVersionId);
  const setupComplete =
    workspace.sources.some((source) => source.status === 'ready') && Boolean(workspace.target);
  const draftHasSubstantiveChanges = Boolean(
    approved && active && hasSubstantiveContractChanges(approved.contract, active.contract),
  );
  const derived = deriveIntegrationReadiness({
    archived: record.status === 'archived',
    setupComplete,
    buildInProgress: facts.buildInProgress,
    openDecisionCount: decisions.filter((decision) => decision.status === 'open').length,
    blockingFailureCount: facts.blockingFailureCount,
    hasApprovedVersion: Boolean(approved),
    draftHasSubstantiveChanges,
    liveVerificationAvailable: false,
    liveVerificationRequired: false,
    liveVerificationPassed: false,
  });
  return integrationReadinessSchema.parse({
    ...derived,
    setupComplete,
    buildInProgress: facts.buildInProgress,
    openDecisionCount: decisions.filter((decision) => decision.status === 'open').length,
    blockingFailureCount: facts.blockingFailureCount,
    warningCount: decisions.filter((decision) => decision.severity === 'warning').length,
    hasApprovedVersion: Boolean(approved),
    draftHasSubstantiveChanges,
    liveVerificationAvailable: false,
    liveVerificationRequired: false,
    liveVerificationPassed: false,
  });
}

function endpointSummaries(integrationId: string) {
  const workspace = getAdapter(integrationId);
  if (!workspace) return { source: null, destination: null };
  const source = workspace.sources.find((item) => item.status === 'ready') ?? workspace.sources[0];
  const target = workspace.target as Record<string, unknown> | null;
  return {
    source: source
      ? { label: source.filename, kind: 'file' as const, format: source.format }
      : null,
    destination: target
      ? { label: String(target.name ?? 'Destination contract'), kind: 'json_schema' as const }
      : null,
  };
}

export function integrationSummary(record: IntegrationRecord): IntegrationSummary {
  const readiness = integrationReadiness(record.id)!;
  const endpoints = endpointSummaries(record.id);
  const active = getContractVersion(record.activeDraftVersionId);
  const approved = record.latestPublishedVersionId
    ? getContractVersion(record.latestPublishedVersionId)
    : undefined;
  const facts = getIntegrationOperationalFacts(record.id);
  const exportEvent = approved
    ? listAuditEvents({ action: 'contract.exported', subjectId: approved.id, limit: 1 }).events[0]
    : undefined;
  return integrationSummarySchema.parse({
    id: record.id,
    name: record.name,
    purpose: record.purpose,
    ...endpoints,
    status: readiness.status,
    nextAction: readiness.nextAction,
    openDecisionCount: readiness.openDecisionCount,
    blockingFailureCount: readiness.blockingFailureCount,
    warningCount: readiness.warningCount,
    activeDraftVersion:
      typeof (active?.contract.metadata as Record<string, unknown> | undefined)?.version === 'string'
        ? String((active!.contract.metadata as Record<string, unknown>).version)
        : active?.semanticVersion ?? null,
    approvedVersion: approved?.semanticVersion ?? null,
    lastVerifiedAt: facts.lastVerifiedAt,
    lastExportedAt: exportEvent?.createdAt ?? null,
    updatedAt: record.updatedAt,
  });
}

export function listIntegrationSummaries(projectId?: string): IntegrationSummary[] {
  return listIntegrationPresentationSnapshots()
    .filter((snapshot) => !projectId || snapshot.record.projectId === projectId)
    .map((snapshot) => {
      const source =
        snapshot.draft.source && typeof snapshot.draft.source === 'object'
          ? (snapshot.draft.source as { fields?: unknown }).fields
          : undefined;
      const summaryContext: DecisionContext = {
        draft: snapshot.draft,
        target: snapshot.target,
        sourceNames:
          source && typeof source === 'object' && !Array.isArray(source)
            ? Object.keys(source as Record<string, unknown>)
            : [],
        validateMappings: false,
      };
      const mappingItems = mappingDecisions(snapshot.record.id, summaryContext);
      const requiredTargetItems = requiredTargetDecisions(snapshot.record.id, summaryContext);
      const openDecisionCount =
        mappingItems.length + requiredTargetItems.length + snapshot.openClarificationCount;
      const warningCount = [...mappingItems, ...requiredTargetItems].filter(
        (decision) => decision.severity === 'warning',
      ).length;
      const setupComplete = snapshot.source?.status === 'ready' && Boolean(snapshot.target);
      const draftHasSubstantiveChanges = Boolean(
        snapshot.published &&
          hasSubstantiveContractChanges(snapshot.published.contract, snapshot.draft),
      );
      const readiness = deriveIntegrationReadiness({
        archived: snapshot.record.status === 'archived',
        setupComplete,
        buildInProgress: snapshot.facts.buildInProgress,
        openDecisionCount,
        blockingFailureCount: snapshot.facts.blockingFailureCount,
        hasApprovedVersion: Boolean(snapshot.published),
        draftHasSubstantiveChanges,
        liveVerificationAvailable: false,
        liveVerificationRequired: false,
        liveVerificationPassed: false,
      });
      const metadata =
        snapshot.draft.metadata && typeof snapshot.draft.metadata === 'object'
          ? (snapshot.draft.metadata as Record<string, unknown>)
          : {};
      return integrationSummarySchema.parse({
        id: snapshot.record.id,
        name: snapshot.record.name,
        purpose: snapshot.record.purpose,
        source: snapshot.source
          ? {
              label: snapshot.source.filename,
              kind: 'file',
              format: snapshot.source.format,
            }
          : null,
        destination: snapshot.target
          ? { label: snapshot.target.name, kind: 'json_schema' }
          : null,
        ...readiness,
        openDecisionCount,
        blockingFailureCount: snapshot.facts.blockingFailureCount,
        warningCount,
        activeDraftVersion:
          typeof metadata.version === 'string'
            ? metadata.version
            : snapshot.activeSemanticVersion,
        approvedVersion: snapshot.published?.semanticVersion ?? null,
        lastVerifiedAt: snapshot.facts.lastVerifiedAt,
        lastExportedAt: snapshot.lastExportedAt,
        updatedAt: snapshot.record.updatedAt,
      });
    });
}

export function integrationDetail(integrationId: string): IntegrationDetail | undefined {
  const record = getIntegrationRecord(integrationId);
  if (!record) return undefined;
  return integrationDetailSchema.parse({
    ...integrationSummary(record),
    readiness: integrationReadiness(integrationId),
    capabilities: integrationCapabilities,
  });
}

export function latestIntegrationBuildTask(
  integrationId: string,
): AIAnalysisTaskRecord | undefined {
  const { sqlite } = openDatabase();
  let taskId: string | undefined;
  try {
    const row = sqlite
      .prepare(
        `SELECT id
           FROM ai_analysis_tasks
          WHERE adapter_id=?
            AND json_type(exclusions_json, '$.integrationBuild')='object'
          ORDER BY created_at DESC, id DESC
          LIMIT 1`,
      )
      .get(integrationId) as { id: string } | undefined;
    taskId = row?.id;
  } finally {
    sqlite.close();
  }
  return taskId ? getAIAnalysisTask(taskId) : undefined;
}

const activityTitles: Record<string, string> = {
  'adapter.created': 'Integration initialized',
  'integration.created': 'Integration created',
  'integration.updated': 'Integration updated',
  'integration.archive': 'Integration archived',
  'integration.restore': 'Integration restored',
  'integration.creation_draft_saved': 'Creation progress saved',
  'integration.build_applied': 'First draft built',
  'integration.rule_created': 'Rule added',
  'integration.rule_updated': 'Rule updated',
  'integration.rule_deleted': 'Rule removed',
  'mapping.draft_saved': 'Mapping draft updated',
  'clarification.created': 'Clarification requested',
  'clarification.imported': 'Clarification answered',
  'source.uploaded': 'Source contract imported',
  'source.field_override': 'Source field updated',
  'target_schema.created': 'Destination contract imported',
  'approval.requested': 'Version approval requested',
  'approval.approved': 'Version approved',
  'approval.rejected': 'Version rejected',
  'contract.published': 'Version published',
  'contract.exported': 'Package exported',
  'integration.package_downloaded': 'Package downloaded',
  'drift.detected': 'Contract drift detected',
  'execution.queued': 'Execution queued',
  'execution.started': 'Execution started',
  'execution.completed': 'Execution completed',
  'execution.failed': 'Execution failed',
  'execution.cancel_requested': 'Execution cancellation requested',
  'execution.cancelled': 'Execution cancelled',
  'execution.deleted': 'Execution deleted',
};

function auditMetadata(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function integrationActivity(integrationId: string): IntegrationActivityItem[] | undefined {
  const record = getIntegrationRecord(integrationId);
  const workspace = getAdapter(integrationId);
  if (!record || !workspace) return undefined;
  const versions = listContractVersions(integrationId);
  const versionIds = new Set(versions.map((version) => version.id));
  const sourceIds = new Set(workspace.sources.map((source) => source.id));
  const ruleIds = new Set(
    listIntegrationRules(integrationId, { includeArchived: true }).map((rule) => rule.id),
  );
  const clarificationIds = new Set(
    versions.flatMap((version) => listClarifications(version.id).map((item) => item.id)),
  );
  const executionIds = new Set(
    listExecutions(500)
      .filter((execution) => versionIds.has(execution.contractVersionId))
      .map((execution) => execution.id),
  );
  const targetId =
    workspace.target && typeof workspace.target === 'object'
      ? String((workspace.target as { id?: unknown }).id ?? '')
      : '';
  const relatedSubjectIds = new Set([
    integrationId,
    ...versionIds,
    ...sourceIds,
    ...ruleIds,
    ...clarificationIds,
    ...executionIds,
    ...(targetId ? [targetId] : []),
  ]);
  const metadataReferencesVersion = (metadata: Record<string, unknown>) =>
    ['contractId', 'contractVersionId', 'publishedContractId', 'nextDraftId'].some(
      (key) => typeof metadata[key] === 'string' && versionIds.has(String(metadata[key])),
    );
  const auditItems = listAuditEvents({ limit: 5000 }).events
    .filter((event) => {
      if (event.action.startsWith('integration.verification_')) return false;
      if (relatedSubjectIds.has(event.subjectId)) return true;
      const metadata = auditMetadata(event.metadata);
      return (
        metadata.integrationId === integrationId ||
        metadata.adapterId === integrationId ||
        metadataReferencesVersion(metadata) ||
        (typeof metadata.sourceArtifactId === 'string' &&
          sourceIds.has(metadata.sourceArtifactId))
      );
    })
    .map((event) =>
      integrationActivityItemSchema.parse({
        id: event.id,
        integrationId,
        kind: 'audit',
        title: activityTitles[event.action] ?? 'Integration activity',
        summary: event.action.replaceAll('.', ' '),
        status: null,
        createdAt: event.createdAt,
      }),
    );
  const verificationItems = listIntegrationVerificationRuns(integrationId).map((run) => {
    const passed = Number(run.summary.passed ?? 0);
    const failed = Number(run.summary.failed ?? 0);
    const warnings = Number(run.summary.warnings ?? 0);
    return integrationActivityItemSchema.parse({
      id: run.id,
      integrationId,
      kind: 'verification',
      title: run.kind === 'local' ? 'Safe tests completed' : 'Live verification completed',
      summary: `${passed} passed · ${failed} failed · ${warnings} need expected results`,
      status: run.status,
      createdAt: run.completedAt ?? run.createdAt,
    });
  });
  const aiItems = listAICalls().flatMap((call) => {
    let metadata: Record<string, unknown>;
    try {
      metadata = JSON.parse(String(call.metadata_json ?? '{}')) as Record<string, unknown>;
    } catch {
      return [];
    }
    if (metadata.integrationId !== integrationId) return [];
    const task = String(call.task ?? '');
    const provider = typeof metadata.provider === 'string' ? metadata.provider : 'Configured provider';
    const model = typeof metadata.model === 'string' ? metadata.model : 'configured model';
    return [
      integrationActivityItemSchema.parse({
        id: String(call.id),
        integrationId,
        kind: 'ai',
        title:
          task === 'integration_intent'
            ? 'Integration description interpreted'
            : task === 'integration_rule'
              ? 'Rule interpreted'
              : 'AI analysis completed',
        summary: `${provider} · ${model}; only fingerprints and bounded metadata retained`,
        status: typeof call.status === 'string' ? call.status : null,
        createdAt: String(call.created_at),
      }),
    ];
  });
  return [...auditItems, ...verificationItems, ...aiItems]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, 200);
}

export function publicCreationDraft(integrationId: string) {
  const draft = getIntegrationCreationDraft(integrationId);
  if (!draft) return undefined;
  return integrationCreationDraftSchema.parse({
    id: draft.id,
    goal: draft.goal,
    sourceDescriptor: draft.sourceDescriptor,
    destinationDescriptor: draft.destinationDescriptor,
    sourceArtifactId: draft.sourceArtifactId,
    targetSchemaId: draft.targetSchemaId,
    contextRules: draft.contextRules,
    currentStep: draft.currentStep,
    createdIntegrationId: draft.integrationId,
    updatedAt: draft.updatedAt,
  });
}

export { createIntegration };
