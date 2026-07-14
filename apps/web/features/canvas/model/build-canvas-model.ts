import type { IntegrationDecision, IntegrationDetail } from '@morphism/domain';

export type CanvasFilter = 'all' | 'open_decisions' | 'risks' | 'rules' | 'custom_logic';
export type CanvasGrouping = 'comfortable' | 'compact';
export type CanvasPathStatus = 'verified' | 'open' | 'failing' | 'ignored';

export type CanvasNodeData = {
  label: string;
  subtitle: string;
  fields: string[];
  decisionIds: string[];
  kind: 'source' | 'compiler' | 'destination' | 'source-group' | 'destination-group';
} & Record<string, unknown>;

export type CanvasEdgeData = {
  status: CanvasPathStatus;
  decisionIds: string[];
  label: string;
} & Record<string, unknown>;

export type CanvasNodeModel = {
  id: string;
  type: 'sourceContract' | 'compiler' | 'destinationContract' | 'fieldGroup';
  position: { x: number; y: number };
  data: CanvasNodeData;
  ariaLabel: string;
  draggable: true;
  selectable: boolean;
  focusable: boolean;
};

export type CanvasEdgeModel = {
  id: string;
  source: string;
  target: string;
  type: 'mapping';
  data: CanvasEdgeData;
  ariaLabel: string;
  focusable: boolean;
  selectable: boolean;
  deletable: false;
};

export type CanvasAccessibleRow = {
  decisionId: string;
  title: string;
  question: string;
  status: CanvasPathStatus;
  sourceFields: string[];
  destinationFields: string[];
  transform: string;
  markers: string[];
};

export type CanvasModel = {
  nodes: CanvasNodeModel[];
  edges: CanvasEdgeModel[];
  rows: CanvasAccessibleRow[];
  counts: { relationships: number; open: number; risks: number; rules: number; customLogic: number };
};

type CanvasState = {
  integration: IntegrationDetail;
  decisions: IntegrationDecision[];
};

export function canvasRouteState({
  pending,
  error,
  hasModel,
}: {
  pending: boolean;
  error: boolean;
  hasModel: boolean;
}) {
  if (error) return 'error' as const;
  if (pending || !hasModel) return 'loading' as const;
  return 'ready' as const;
}

function includesFilter(decision: IntegrationDecision, filter: CanvasFilter) {
  switch (filter) {
    case 'all':
      return true;
    case 'open_decisions':
      return decision.status === 'open';
    case 'risks':
      return decision.category === 'risk';
    case 'rules':
      return decision.affectedArtifacts.some((artifact) => artifact.kind === 'rule');
    case 'custom_logic':
      return decision.affectedArtifacts.some((artifact) => artifact.kind === 'code');
  }
}

function includesQuery(decision: IntegrationDecision, query: string) {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return true;
  return [
    decision.title,
    decision.question,
    ...decision.sourceRefs.flatMap((reference) => [reference.path, reference.label]),
    ...decision.destinationRefs.flatMap((reference) => [reference.path, reference.label]),
  ].some((value) => value.toLocaleLowerCase().includes(normalized));
}

function decisionStatus(decision: IntegrationDecision): CanvasPathStatus {
  if (decision.status === 'skipped') return 'ignored';
  if (decision.status === 'resolved') return 'verified';
  if (decision.category === 'validation_conflict') return 'failing';
  return 'open';
}

const statusPriority: Record<CanvasPathStatus, number> = {
  verified: 0,
  ignored: 1,
  open: 2,
  failing: 3,
};

function strongestStatus(statuses: CanvasPathStatus[]) {
  return statuses.reduce<CanvasPathStatus>(
    (strongest, status) => (statusPriority[status] > statusPriority[strongest] ? status : strongest),
    'verified',
  );
}

function uniqueFields(
  decisions: IntegrationDecision[],
  side: 'sourceRefs' | 'destinationRefs',
) {
  const fields = new Map<string, string>();
  for (const decision of decisions) {
    for (const reference of decision[side]) fields.set(reference.path, reference.label);
  }
  return [...fields.entries()]
    .map(([path, label]) => ({ path, label }))
    .sort((left, right) => left.path.localeCompare(right.path));
}

function chunk<T>(values: T[], size: number) {
  const groups: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    groups.push(values.slice(index, index + size));
  }
  return groups;
}

function groupPositions<T>(groups: T[][], start = 145) {
  let y = start;
  return groups.map((group) => {
    const position = y;
    y += 82 + group.length * 22 + 32;
    return position;
  });
}

function markers(decision: IntegrationDecision) {
  const values = new Set<string>();
  if (decision.status === 'open') values.add('Open decision');
  if (decision.category === 'risk') values.add('Risk');
  if (decision.affectedArtifacts.some((artifact) => artifact.kind === 'rule')) values.add('Rule');
  if (decision.affectedArtifacts.some((artifact) => artifact.kind === 'code')) values.add('Custom logic');
  return [...values];
}

export function buildCanvasModel(
  { integration, decisions }: CanvasState,
  {
    filter,
    grouping,
    query,
  }: { filter: CanvasFilter; grouping: CanvasGrouping; query: string },
): CanvasModel {
  const visible = decisions.filter(
    (decision) => includesFilter(decision, filter) && includesQuery(decision, query),
  );
  const groupSize = grouping === 'compact' ? 40 : 12;
  const sourceFields = uniqueFields(visible, 'sourceRefs');
  const destinationFields = uniqueFields(visible, 'destinationRefs');
  const sourceGroups = chunk(sourceFields, groupSize);
  const destinationGroups = chunk(destinationFields, groupSize);
  const sourceGroupPositions = groupPositions(sourceGroups);
  const destinationGroupPositions = groupPositions(destinationGroups);
  const sourceGroupByField = new Map<string, string>();
  const destinationGroupByField = new Map<string, string>();

  sourceGroups.forEach((group, index) => {
    for (const field of group) sourceGroupByField.set(field.path, `source-fields-${index}`);
  });
  destinationGroups.forEach((group, index) => {
    for (const field of group) destinationGroupByField.set(field.path, `destination-fields-${index}`);
  });

  const sourceLabel = integration.source?.label ?? 'Source contract pending';
  const destinationLabel = integration.destination?.label ?? 'Destination contract pending';
  const nodes: CanvasNodeModel[] = [
    {
      id: 'source-contract',
      type: 'sourceContract',
      position: { x: 0, y: 0 },
      data: {
        label: sourceLabel,
        subtitle: integration.source?.format ?? integration.source?.kind ?? 'Contract pending',
        fields: [],
        decisionIds: visible.map((decision) => decision.id),
        kind: 'source',
      },
      ariaLabel: `Source contract, ${sourceLabel}`,
      draggable: true,
      selectable: true,
      focusable: true,
    },
    ...sourceGroups.map<CanvasNodeModel>((group, index) => ({
      id: `source-fields-${index}`,
      type: 'fieldGroup',
      position: { x: 0, y: sourceGroupPositions[index]! },
      data: {
        label: `Source fields ${index * groupSize + 1}–${index * groupSize + group.length}`,
        subtitle: `${group.length} fields`,
        fields: group.map((field) => field.label),
        decisionIds: visible
          .filter((decision) => decision.sourceRefs.some((reference) => group.some((field) => field.path === reference.path)))
          .map((decision) => decision.id),
        kind: 'source-group',
      },
      ariaLabel: `Source field group ${index + 1}, ${group.length} fields`,
      draggable: true,
      selectable: true,
      focusable: true,
    })),
    {
      id: 'morphism-compiler',
      type: 'compiler',
      position: {
        x: 390,
        y: Math.max(170, Math.max(sourceGroups.length, destinationGroups.length) * 55),
      },
      data: {
        label: 'Morphism compiler',
        subtitle: `${visible.length} consequential ${visible.length === 1 ? 'path' : 'paths'}`,
        fields: ['Validate source', 'Apply rules', 'Transform', 'Validate destination'],
        decisionIds: visible.map((decision) => decision.id),
        kind: 'compiler',
      },
      ariaLabel: `Morphism compiler, ${visible.length} consequential paths`,
      draggable: true,
      selectable: false,
      focusable: false,
    },
    {
      id: 'destination-contract',
      type: 'destinationContract',
      position: { x: 790, y: 0 },
      data: {
        label: destinationLabel,
        subtitle:
          integration.destination?.format ?? integration.destination?.kind ?? 'Contract pending',
        fields: [],
        decisionIds: visible.map((decision) => decision.id),
        kind: 'destination',
      },
      ariaLabel: `Destination contract, ${destinationLabel}`,
      draggable: true,
      selectable: true,
      focusable: true,
    },
    ...destinationGroups.map<CanvasNodeModel>((group, index) => ({
      id: `destination-fields-${index}`,
      type: 'fieldGroup',
      position: { x: 790, y: destinationGroupPositions[index]! },
      data: {
        label: `Destination fields ${index * groupSize + 1}–${index * groupSize + group.length}`,
        subtitle: `${group.length} fields`,
        fields: group.map((field) => field.label),
        decisionIds: visible
          .filter((decision) => decision.destinationRefs.some((reference) => group.some((field) => field.path === reference.path)))
          .map((decision) => decision.id),
        kind: 'destination-group',
      },
      ariaLabel: `Destination field group ${index + 1}, ${group.length} fields`,
      draggable: true,
      selectable: true,
      focusable: true,
    })),
  ];

  const accumulator = new Map<
    string,
    { source: string; target: string; statuses: CanvasPathStatus[]; decisionIds: Set<string> }
  >();
  const addEdge = (source: string, target: string, item: IntegrationDecision) => {
    const id = `${source}--${target}`;
    const current = accumulator.get(id) ?? {
      source,
      target,
      statuses: [],
      decisionIds: new Set<string>(),
    };
    current.statuses.push(decisionStatus(item));
    current.decisionIds.add(item.id);
    accumulator.set(id, current);
  };

  for (const item of visible) {
    const sourceIds = new Set(
      item.sourceRefs.map((reference) => sourceGroupByField.get(reference.path)).filter(Boolean),
    );
    const destinationIds = new Set(
      item.destinationRefs
        .map((reference) => destinationGroupByField.get(reference.path))
        .filter(Boolean),
    );
    for (const sourceId of sourceIds.size > 0 ? sourceIds : new Set(['source-contract'])) {
      addEdge(sourceId!, 'morphism-compiler', item);
    }
    for (const destinationId of destinationIds.size > 0 ? destinationIds : new Set(['destination-contract'])) {
      addEdge('morphism-compiler', destinationId!, item);
    }
  }

  const edges = [...accumulator.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map<CanvasEdgeModel>(([id, item]) => {
      const status = strongestStatus(item.statuses);
      const decisionIds = [...item.decisionIds].sort();
      return {
        id,
        source: item.source,
        target: item.target,
        type: 'mapping',
        data: {
          status,
          decisionIds,
          label: `${decisionIds.length} ${decisionIds.length === 1 ? 'decision' : 'decisions'}`,
        },
        ariaLabel: `${status} transformation path with ${decisionIds.length} ${decisionIds.length === 1 ? 'decision' : 'decisions'}`,
        focusable: status === 'open' || status === 'failing',
        selectable: true,
        deletable: false,
      };
    });

  const rows = visible.map<CanvasAccessibleRow>((item) => ({
    decisionId: item.id,
    title: item.title,
    question: item.question,
    status: decisionStatus(item),
    sourceFields: item.sourceRefs.map((reference) => reference.path),
    destinationFields: item.destinationRefs.map((reference) => reference.path),
    transform: item.recommendation?.label ?? 'Decision required',
    markers: markers(item),
  }));

  return {
    nodes,
    edges,
    rows,
    counts: {
      relationships: rows.length,
      open: rows.filter((row) => row.status === 'open' || row.status === 'failing').length,
      risks: visible.filter((item) => item.category === 'risk').length,
      rules: visible.filter((item) => item.affectedArtifacts.some((artifact) => artifact.kind === 'rule')).length,
      customLogic: visible.filter((item) => item.affectedArtifacts.some((artifact) => artifact.kind === 'code')).length,
    },
  };
}
