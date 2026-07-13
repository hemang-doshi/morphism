export type ExecutionStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export type BrowserExecution = {
  id: string;
  contractVersionId: string;
  status: ExecutionStatus;
  production: boolean;
  outputFormat: 'json' | 'ndjson' | 'csv';
  inputFilename: string;
  inputChecksum: string | null;
  outputChecksum: string | null;
  acceptedRows: number;
  rejectedRows: number;
  error: unknown;
  startedAt: string | null;
  completedAt: string | null;
  expiresAt: string | null;
  traceId: string;
  createdAt: string;
  progress: number;
  cancellationRequested: boolean;
  artifacts: {
    output: boolean;
    report: boolean;
    html: boolean;
    lineage: boolean;
    rejected: boolean;
  };
};

export type AuditEvent = {
  id: string;
  actorId: string;
  action: string;
  subjectType: string;
  subjectId: string;
  eventHash: string;
  createdAt: string;
};

export type AuditFeed = {
  chainValid: boolean;
  events: AuditEvent[];
};

export type ActivityKind = 'execution' | 'verification' | 'ai' | 'audit';
export type ActivityTone = 'neutral' | 'progress' | 'success' | 'warning' | 'danger';

export type ActivityTechnicalDetail = {
  label: string;
  value: string;
};

export type ActivityFeedItem = {
  id: string;
  kind: ActivityKind;
  tone: ActivityTone;
  title: string;
  summary: string;
  createdAt: string;
  status: string | null;
  href: string | null;
  technicalDetails: ActivityTechnicalDetail[];
};

function rowCount(value: number, state: 'accepted' | 'rejected') {
  return `${value} ${state} ${value === 1 ? 'row' : 'rows'}`;
}

function executionTone(status: ExecutionStatus): ActivityTone {
  if (status === 'completed') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'cancelled') return 'warning';
  return 'progress';
}

function executionTitle(status: ExecutionStatus) {
  switch (status) {
    case 'queued':
      return 'Run queued';
    case 'running':
      return 'Run in progress';
    case 'completed':
      return 'Run completed';
    case 'failed':
      return 'Run failed';
    case 'cancelled':
      return 'Run cancelled';
  }
}

function executionSummary(execution: BrowserExecution) {
  if (execution.status === 'completed') {
    return `${execution.inputFilename} finished with ${rowCount(execution.acceptedRows, 'accepted')} and ${rowCount(execution.rejectedRows, 'rejected')}.`;
  }
  if (execution.status === 'failed') {
    return `${execution.inputFilename} stopped before completion. Open the run for its sanitized failure report.`;
  }
  if (execution.status === 'cancelled') {
    return `${execution.inputFilename} was cancelled. Completed artifacts remain governed by their retention window.`;
  }
  if (execution.status === 'running') {
    return `${execution.inputFilename} is being transformed locally (${execution.progress}% complete).`;
  }
  return `${execution.inputFilename} is waiting for the local deterministic worker.`;
}

function executionDetails(execution: BrowserExecution): ActivityTechnicalDetail[] {
  const artifactNames = Object.entries(execution.artifacts)
    .filter(([, available]) => available)
    .map(([name]) => name)
    .join(', ');
  return [
    { label: 'Execution', value: execution.id },
    { label: 'Contract version', value: execution.contractVersionId },
    { label: 'Trace', value: execution.traceId },
    {
      label: 'Contract mode',
      value: execution.production ? 'Approved production contract' : 'Non-production draft',
    },
    { label: 'Output format', value: execution.outputFormat.toUpperCase() },
    ...(execution.inputChecksum
      ? [{ label: 'Input checksum', value: execution.inputChecksum }]
      : []),
    ...(execution.outputChecksum
      ? [{ label: 'Output checksum', value: execution.outputChecksum }]
      : []),
    ...(artifactNames ? [{ label: 'Available artifacts', value: artifactNames }] : []),
  ];
}

function auditKind(action: string): ActivityKind {
  if (action.startsWith('ai.') || action.startsWith('ai_analysis.')) return 'ai';
  if (action.startsWith('verification.') || action.includes('verification')) return 'verification';
  if (action.startsWith('execution.')) return 'execution';
  return 'audit';
}

function actionStatus(action: string) {
  return action.split('.').at(-1)?.replaceAll('_', ' ') ?? action;
}

function auditTone(action: string): ActivityTone {
  const status = actionStatus(action);
  if (/failed|rejected|deleted/.test(status)) return 'danger';
  if (/cancel|archive|warning/.test(status)) return 'warning';
  if (/queued|running|requested/.test(status)) return 'progress';
  if (/completed|passed|approved|published|created|exported|restored/.test(status)) return 'success';
  return 'neutral';
}

function auditPresentation(action: string): Pick<ActivityFeedItem, 'title' | 'summary'> {
  const known: Record<string, Pick<ActivityFeedItem, 'title' | 'summary'>> = {
    'integration.created': {
      title: 'Integration created',
      summary: 'A new Integration workspace and recoverable first draft were created.',
    },
    'integration.updated': {
      title: 'Integration updated',
      summary: 'Integration details were updated without changing an approved version.',
    },
    'integration.archive': {
      title: 'Integration archived',
      summary: 'The Integration was removed from active work while its evidence was retained.',
    },
    'integration.restore': {
      title: 'Integration restored',
      summary: 'The archived Integration returned to the active library.',
    },
    'integration.creation_draft_saved': {
      title: 'Creation progress saved',
      summary: 'The recoverable Integration setup draft was updated.',
    },
    'ai.queued': {
      title: 'AI request queued',
      summary: 'Morphism queued an AI-assisted analysis under the configured BYOK provider boundary.',
    },
    'ai.running': {
      title: 'AI request in progress',
      summary: 'The configured provider is processing a privacy-previewed Morphism request.',
    },
    'ai.completed': {
      title: 'AI draft completed',
      summary: 'An AI-assisted proposal completed and remains subject to deterministic validation and review.',
    },
    'ai.failed': {
      title: 'AI request failed',
      summary: 'The provider request failed. Morphism retained operational evidence without exposing a raw response.',
    },
    'ai_analysis.queued': {
      title: 'AI analysis queued',
      summary: 'A persistent AI analysis task entered the local queue.',
    },
    'ai_analysis.completed': {
      title: 'AI analysis completed',
      summary: 'A persistent AI analysis task completed and its validated result became available.',
    },
    'ai_analysis.failed': {
      title: 'AI analysis failed',
      summary: 'A persistent AI analysis task ended without a usable validated result.',
    },
    'execution.queued': {
      title: 'Run entered the queue',
      summary: 'A local execution was pinned to a contract version and queued for processing.',
    },
    'execution.cancel_requested': {
      title: 'Run cancellation requested',
      summary: 'The local worker was asked to stop a queued or running execution.',
    },
    'execution.failed_rows_rerun': {
      title: 'Failed rows queued again',
      summary: 'Rejected rows were prepared for another local run against an explicitly selected contract version.',
    },
    'execution.deleted': {
      title: 'Run evidence deleted',
      summary: 'The execution and its retained artifacts were removed under the configured policy.',
    },
    'approval.requested': {
      title: 'Version approval requested',
      summary: 'An immutable version candidate entered the configured approval workflow.',
    },
    'contract.published': {
      title: 'Version approved',
      summary: 'A contract version passed governance gates and became immutable.',
    },
    'contract.exported': {
      title: 'Package exported',
      summary: 'A generated Integration package was prepared from an approved contract version.',
    },
  };
  if (known[action]) return known[action];

  const kind = auditKind(action);
  const status = actionStatus(action);
  const subject = action.split('.')[0]?.replaceAll('_', ' ') ?? 'workspace';
  const title = `${subject.charAt(0).toUpperCase()}${subject.slice(1)} ${status}`;
  const prefix =
    kind === 'verification'
      ? 'A verification event was recorded'
      : kind === 'ai'
        ? 'An AI workflow event was recorded'
        : kind === 'execution'
          ? 'A local execution event was recorded'
          : 'An auditable workspace change was recorded';
  return { title, summary: `${prefix}. Open technical details for its identifiers.` };
}

function auditHref(event: AuditEvent): string | null {
  if (event.subjectType === 'execution')
    return `/activity/executions/${encodeURIComponent(event.subjectId)}`;
  if (event.action.startsWith('integration.') && event.subjectType === 'adapter') {
    return `/integrations/${encodeURIComponent(event.subjectId)}/overview`;
  }
  return null;
}

function executionItem(execution: BrowserExecution): ActivityFeedItem {
  return {
    id: `execution:${execution.id}`,
    kind: 'execution',
    tone: executionTone(execution.status),
    title: executionTitle(execution.status),
    summary: executionSummary(execution),
    createdAt: execution.completedAt ?? execution.startedAt ?? execution.createdAt,
    status: execution.status,
    href: `/activity/executions/${encodeURIComponent(execution.id)}`,
    technicalDetails: executionDetails(execution),
  };
}

function auditItem(event: AuditEvent): ActivityFeedItem {
  const presentation = auditPresentation(event.action);
  return {
    id: `audit:${event.id}`,
    kind: auditKind(event.action),
    tone: auditTone(event.action),
    ...presentation,
    createdAt: event.createdAt,
    status: actionStatus(event.action),
    href: auditHref(event),
    technicalDetails: [
      { label: 'Action', value: event.action },
      { label: 'Subject type', value: event.subjectType },
      { label: 'Subject', value: event.subjectId },
      { label: 'Actor', value: event.actorId },
      { label: 'Event', value: event.id },
      { label: 'Evidence hash', value: event.eventHash },
    ],
  };
}

export function aggregateActivity(
  executions: BrowserExecution[],
  audit: AuditFeed,
): ActivityFeedItem[] {
  return [...executions.map(executionItem), ...audit.events.map(auditItem)].sort((left, right) => {
    const byTime = Date.parse(right.createdAt) - Date.parse(left.createdAt);
    return byTime || left.id.localeCompare(right.id);
  });
}
