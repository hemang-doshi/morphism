import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const organisations = sqliteTable('organisations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  mode: text('mode').notNull(),
  policyJson: text('policy_json').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  displayName: text('display_name').notNull(),
  status: text('status').notNull(),
  createdAt: text('created_at').notNull(),
});
export const memberships = sqliteTable(
  'memberships',
  {
    organisationId: text('organisation_id')
      .notNull()
      .references(() => organisations.id),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').notNull(),
    rawDataAccess: integer('raw_data_access', { mode: 'boolean' }).notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.organisationId, table.userId] })],
);
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  organisationId: text('organisation_id')
    .notNull()
    .references(() => organisations.id),
  name: text('name').notNull(),
  description: text('description').notNull(),
  partnerName: text('partner_name').notNull(),
  status: text('status').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  archivedAt: text('archived_at'),
});
export const adapters = sqliteTable('adapters', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id),
  name: text('name').notNull(),
  description: text('description').notNull(),
  activeDraftVersionId: text('active_draft_version_id'),
  latestPublishedVersionId: text('latest_published_version_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
export const sourceArtifacts = sqliteTable('source_artifacts', {
  id: text('id').primaryKey(),
  adapterId: text('adapter_id')
    .notNull()
    .references(() => adapters.id),
  filename: text('filename').notNull(),
  format: text('format').notNull(),
  checksum: text('checksum').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  rowCount: integer('row_count'),
  fieldCount: integer('field_count'),
  selectedSheet: text('selected_sheet'),
  retentionMode: text('retention_mode').notNull(),
  encryptedPath: text('encrypted_path'),
  profileJson: text('profile_json'),
  status: text('status').notNull(),
  errorJson: text('error_json'),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at'),
});
export const targetSchemas = sqliteTable('target_schemas', {
  id: text('id').primaryKey(),
  organisationId: text('organisation_id')
    .notNull()
    .references(() => organisations.id),
  name: text('name').notNull(),
  version: integer('version').notNull(),
  schemaJson: text('schema_json').notNull(),
  checksum: text('checksum').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
});
export const contractVersions = sqliteTable('contract_versions', {
  id: text('id').primaryKey(),
  adapterId: text('adapter_id')
    .notNull()
    .references(() => adapters.id),
  semanticVersion: text('semantic_version'),
  status: text('status').notNull(),
  contractJson: text('contract_json').notNull(),
  checksum: text('checksum'),
  sourceArtifactId: text('source_artifact_id').references(() => sourceArtifacts.id),
  targetSchemaId: text('target_schema_id').references(() => targetSchemas.id),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
  publishedAt: text('published_at'),
});
export const auditEvents = sqliteTable('audit_events', {
  id: text('id').primaryKey(),
  organisationId: text('organisation_id')
    .notNull()
    .references(() => organisations.id),
  actorId: text('actor_id').notNull(),
  action: text('action').notNull(),
  subjectType: text('subject_type').notNull(),
  subjectId: text('subject_id').notNull(),
  metadataJson: text('metadata_json').notNull(),
  previousHash: text('previous_hash'),
  eventHash: text('event_hash').notNull(),
  createdAt: text('created_at').notNull(),
});
export const mappingMemory = sqliteTable('mapping_memory', {
  id: text('id').primaryKey(),
  organisationId: text('organisation_id')
    .notNull()
    .references(() => organisations.id),
  targetSchemaId: text('target_schema_id')
    .notNull()
    .references(() => targetSchemas.id),
  targetPath: text('target_path').notNull(),
  sourceNamesJson: text('source_names_json').notNull(),
  sourceSignature: text('source_signature').notNull(),
  transformJson: text('transform_json').notNull(),
  aliasesJson: text('aliases_json').notNull(),
  approvals: integer('approvals').notNull(),
  updatedAt: text('updated_at').notNull(),
});
export const aiProviderConfigs = sqliteTable('ai_provider_configs', {
  id: text('id').primaryKey(),
  organisationId: text('organisation_id')
    .notNull()
    .references(() => organisations.id),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  endpoint: text('endpoint'),
  encryptedSecret: text('encrypted_secret'),
  configJson: text('config_json').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
export const aiAnalysisTasks = sqliteTable('ai_analysis_tasks', {
  id: text('id').primaryKey(),
  adapterId: text('adapter_id')
    .notNull()
    .references(() => adapters.id),
  providerConfigId: text('provider_config_id')
    .notNull()
    .references(() => aiProviderConfigs.id),
  previewFingerprint: text('preview_fingerprint').notNull(),
  exclusionsJson: text('exclusions_json').notNull(),
  status: text('status').notNull(),
  stage: text('stage').notNull(),
  attemptCount: integer('attempt_count').notNull(),
  retryAt: text('retry_at'),
  failureCode: text('failure_code'),
  failureMessage: text('failure_message'),
  resultJson: text('result_json'),
  traceId: text('trace_id').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
});
export const aiCalls = sqliteTable('ai_calls', {
  id: text('id').primaryKey(),
  organisationId: text('organisation_id')
    .notNull()
    .references(() => organisations.id),
  projectId: text('project_id').references(() => projects.id),
  providerConfigId: text('provider_config_id').references(() => aiProviderConfigs.id),
  task: text('task').notNull(),
  promptTemplateVersion: text('prompt_template_version').notNull(),
  contextFingerprint: text('context_fingerprint').notNull(),
  responseFingerprint: text('response_fingerprint'),
  tokenEstimate: integer('token_estimate').notNull(),
  costEstimate: text('cost_estimate'),
  status: text('status').notNull(),
  metadataJson: text('metadata_json').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
});

export const clarificationItems = sqliteTable('clarification_items', {
  id: text('id').primaryKey(),
  contractVersionId: text('contract_version_id')
    .notNull()
    .references(() => contractVersions.id),
  mappingRuleId: text('mapping_rule_id'),
  question: text('question').notNull(),
  reason: text('reason').notNull(),
  contextJson: text('context_json').notNull(),
  responseSchemaJson: text('response_schema_json').notNull(),
  sensitivity: text('sensitivity').notNull(),
  answerJson: text('answer_json'),
  status: text('status').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  answeredByLabel: text('answered_by_label'),
  createdAt: text('created_at').notNull(),
  answeredAt: text('answered_at'),
});

export const approvals = sqliteTable('approvals', {
  id: text('id').primaryKey(),
  contractVersionId: text('contract_version_id')
    .notNull()
    .references(() => contractVersions.id),
  actorId: text('actor_id')
    .notNull()
    .references(() => users.id),
  actorRole: text('actor_role').notNull(),
  decision: text('decision').notNull(),
  comment: text('comment').notNull(),
  contractChecksum: text('contract_checksum').notNull(),
  selfApproval: integer('self_approval', { mode: 'boolean' }).notNull(),
  createdAt: text('created_at').notNull(),
});

export const authSessions = sqliteTable('auth_sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
});

export const executions = sqliteTable('executions', {
  id: text('id').primaryKey(),
  contractVersionId: text('contract_version_id')
    .notNull()
    .references(() => contractVersions.id),
  sourceArtifactId: text('source_artifact_id').references(() => sourceArtifacts.id),
  jobId: text('job_id')
    .notNull()
    .references(() => jobs.id),
  status: text('status').notNull(),
  production: integer('production', { mode: 'boolean' }).notNull(),
  outputFormat: text('output_format').notNull(),
  inputFilename: text('input_filename').notNull(),
  inputChecksum: text('input_checksum'),
  outputChecksum: text('output_checksum'),
  acceptedRows: integer('accepted_rows').notNull(),
  rejectedRows: integer('rejected_rows').notNull(),
  outputPath: text('output_path'),
  reportJsonPath: text('report_json_path'),
  reportHtmlPath: text('report_html_path'),
  lineagePath: text('lineage_path'),
  rejectedPath: text('rejected_path'),
  errorJson: text('error_json'),
  idempotencyKey: text('idempotency_key').unique(),
  startedAt: text('started_at'),
  completedAt: text('completed_at'),
  expiresAt: text('expires_at'),
  traceId: text('trace_id').notNull(),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
});

export const integrationMetadata = sqliteTable('integration_metadata', {
  integrationId: text('integration_id')
    .primaryKey()
    .references(() => adapters.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
  setupCompleted: integer('setup_completed', { mode: 'boolean' }).notNull().default(false),
  archivedBy: text('archived_by').references(() => users.id, { onDelete: 'set null' }),
  archivedAt: text('archived_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const integrationCreationDrafts = sqliteTable('integration_creation_drafts', {
  id: text('id').primaryKey(),
  integrationId: text('integration_id')
    .notNull()
    .unique()
    .references(() => adapters.id, { onDelete: 'cascade' }),
  goal: text('goal').notNull().default(''),
  sourceDescriptorJson: text('source_descriptor_json'),
  destinationDescriptorJson: text('destination_descriptor_json'),
  sourceArtifactId: text('source_artifact_id').references(() => sourceArtifacts.id, {
    onDelete: 'set null',
  }),
  targetSchemaId: text('target_schema_id').references(() => targetSchemas.id, {
    onDelete: 'set null',
  }),
  contextRulesJson: text('context_rules_json').notNull().default('[]'),
  currentStep: text('current_step', {
    enum: ['intent', 'confirm', 'source', 'destination', 'context', 'build'],
  })
    .notNull()
    .default('intent'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
});

export const integrationRules = sqliteTable('integration_rules', {
  id: text('id').primaryKey(),
  integrationId: text('integration_id')
    .notNull()
    .references(() => adapters.id, { onDelete: 'cascade' }),
  naturalLanguage: text('natural_language').notNull(),
  structuredJson: text('structured_json'),
  status: text('status', { enum: ['draft', 'active', 'needs_confirmation', 'archived'] })
    .notNull()
    .default('draft'),
  origin: text('origin', { enum: ['user', 'decision'] }).notNull().default('user'),
  sourceDecisionId: text('source_decision_id'),
  revision: integer('revision').notNull().default(1),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const integrationRuleSnapshots = sqliteTable('integration_rule_snapshots', {
  id: text('id').primaryKey(),
  contractVersionId: text('contract_version_id')
    .notNull()
    .references(() => contractVersions.id, { onDelete: 'cascade' }),
  ruleId: text('rule_id').references(() => integrationRules.id, { onDelete: 'set null' }),
  ruleRevision: integer('rule_revision').notNull(),
  normalizedJson: text('normalized_json').notNull(),
  createdAt: text('created_at').notNull(),
});

export const integrationVerificationRuns = sqliteTable('integration_verification_runs', {
  id: text('id').primaryKey(),
  integrationId: text('integration_id')
    .notNull()
    .references(() => adapters.id, { onDelete: 'cascade' }),
  contractVersionId: text('contract_version_id').references(() => contractVersions.id, {
    onDelete: 'set null',
  }),
  contractChecksum: text('contract_checksum').notNull(),
  kind: text('kind', { enum: ['local', 'live'] }).notNull(),
  environment: text('environment', { enum: ['development', 'staging', 'production'] }),
  status: text('status', { enum: ['queued', 'running', 'passed', 'failed', 'cancelled'] }).notNull(),
  summaryJson: text('summary_json').notNull().default('{}'),
  createdBy: text('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  completedAt: text('completed_at'),
});

export const systemState = sqliteTable('system_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const jobs = sqliteTable('jobs', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  status: text('status', { enum: ['queued', 'running', 'completed', 'failed', 'cancelled'] })
    .notNull()
    .default('queued'),
  payload: text('payload').notNull(),
  progress: integer('progress').notNull().default(0),
  cancellationRequested: integer('cancellation_requested', { mode: 'boolean' })
    .notNull()
    .default(false),
  traceId: text('trace_id').notNull(),
  error: text('error'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
