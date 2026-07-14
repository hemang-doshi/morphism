create schema if not exists morphism;

revoke all on schema morphism from public, anon, authenticated;
grant usage on schema morphism to postgres, service_role;

create table morphism.system_state (
  key text primary key,
  value text not null,
  updated_at text not null
);

create table morphism.jobs (
  id text primary key,
  type text not null,
  status text not null default 'queued' check (status in ('queued','running','completed','failed','cancelled')),
  payload text not null,
  progress integer not null default 0 check (progress between 0 and 100),
  cancellation_requested integer not null default 0,
  trace_id text not null,
  error text,
  created_at text not null,
  updated_at text not null
);
create index jobs_status_created_idx on morphism.jobs(status, created_at);

create table morphism.organisations (
  id text primary key,
  name text not null,
  mode text not null,
  policy_json text not null,
  created_at text not null,
  updated_at text not null
);

create table morphism.users (
  id text primary key,
  email text not null unique,
  password_hash text,
  display_name text not null,
  status text not null,
  created_at text not null
);

create table morphism.memberships (
  organisation_id text not null references morphism.organisations(id),
  user_id text not null references morphism.users(id),
  role text not null,
  raw_data_access integer not null default 1,
  created_at text not null,
  primary key (organisation_id, user_id)
);

create table morphism.projects (
  id text primary key,
  organisation_id text not null references morphism.organisations(id),
  name text not null,
  description text not null default '',
  partner_name text not null default '',
  status text not null default 'active',
  created_by text not null references morphism.users(id),
  created_at text not null,
  updated_at text not null,
  archived_at text
);
create index projects_org_status_idx on morphism.projects(organisation_id, status, updated_at);

create table morphism.adapters (
  id text primary key,
  project_id text not null references morphism.projects(id) on delete cascade,
  name text not null,
  description text not null default '',
  active_draft_version_id text,
  latest_published_version_id text,
  created_at text not null,
  updated_at text not null
);
create index adapters_project_idx on morphism.adapters(project_id, updated_at);

create table morphism.source_artifacts (
  id text primary key,
  adapter_id text not null references morphism.adapters(id) on delete cascade,
  filename text not null,
  format text not null,
  checksum text not null,
  size_bytes integer not null,
  row_count integer,
  field_count integer,
  selected_sheet text,
  retention_mode text not null default 'temporary',
  encrypted_path text,
  profile_json text,
  status text not null default 'pending',
  error_json text,
  created_by text not null references morphism.users(id),
  created_at text not null,
  expires_at text
);

create table morphism.target_schemas (
  id text primary key,
  organisation_id text not null references morphism.organisations(id),
  name text not null,
  version integer not null,
  schema_json text not null,
  checksum text not null,
  created_by text not null references morphism.users(id),
  created_at text not null,
  unique (organisation_id, name, version)
);

create table morphism.contract_versions (
  id text primary key,
  adapter_id text not null references morphism.adapters(id) on delete cascade,
  semantic_version text,
  status text not null,
  contract_json text not null,
  checksum text,
  source_artifact_id text references morphism.source_artifacts(id),
  target_schema_id text references morphism.target_schemas(id),
  created_by text not null references morphism.users(id),
  created_at text not null,
  published_at text
);
create index contracts_adapter_status_idx on morphism.contract_versions(adapter_id, status, created_at);

alter table morphism.adapters
  add constraint adapters_active_draft_version_fk
  foreign key (active_draft_version_id) references morphism.contract_versions(id) on delete set null;
alter table morphism.adapters
  add constraint adapters_latest_published_version_fk
  foreign key (latest_published_version_id) references morphism.contract_versions(id) on delete set null;

create table morphism.audit_events (
  id text primary key,
  organisation_id text not null references morphism.organisations(id),
  actor_id text not null,
  action text not null,
  subject_type text not null,
  subject_id text not null,
  metadata_json text not null,
  previous_hash text,
  event_hash text not null,
  created_at text not null
);

create table morphism.mapping_memory (
  id text primary key,
  organisation_id text not null references morphism.organisations(id),
  target_schema_id text not null references morphism.target_schemas(id),
  target_path text not null,
  source_names_json text not null,
  source_signature text not null,
  transform_json text not null,
  aliases_json text not null default '[]',
  approvals integer not null default 1,
  updated_at text not null,
  unique (organisation_id, target_schema_id, target_path, source_signature)
);
create index mapping_memory_target_idx on morphism.mapping_memory(organisation_id, target_schema_id, target_path);

create table morphism.ai_provider_configs (
  id text primary key,
  organisation_id text not null references morphism.organisations(id),
  provider text not null,
  model text not null,
  endpoint text,
  encrypted_secret text,
  config_json text not null,
  created_at text not null,
  updated_at text not null
);
create index ai_provider_configs_org_idx on morphism.ai_provider_configs(organisation_id, updated_at);

create table morphism.ai_analysis_tasks (
  id text primary key,
  adapter_id text not null references morphism.adapters(id) on delete cascade,
  provider_config_id text not null references morphism.ai_provider_configs(id) on delete cascade,
  preview_fingerprint text not null,
  exclusions_json text not null default '{}',
  status text not null check (status in ('queued','preparing_context','analyzing','retrying','completed','failed','cancelled')),
  stage text not null,
  attempt_count integer not null default 0,
  retry_at text,
  failure_code text,
  failure_message text,
  result_json text,
  trace_id text not null,
  created_by text not null references morphism.users(id),
  created_at text not null,
  updated_at text not null,
  completed_at text
);
create index ai_analysis_tasks_status_updated_idx on morphism.ai_analysis_tasks(status, updated_at);
create index ai_analysis_tasks_adapter_idx on morphism.ai_analysis_tasks(adapter_id, created_at);

create table morphism.ai_calls (
  id text primary key,
  organisation_id text not null references morphism.organisations(id),
  project_id text references morphism.projects(id) on delete set null,
  provider_config_id text references morphism.ai_provider_configs(id) on delete set null,
  task text not null,
  prompt_template_version text not null,
  context_fingerprint text not null,
  response_fingerprint text,
  token_estimate integer not null,
  cost_estimate text,
  status text not null,
  metadata_json text not null default '{}',
  created_by text not null references morphism.users(id),
  created_at text not null
);
create index ai_calls_org_created_idx on morphism.ai_calls(organisation_id, created_at);

create table morphism.clarification_items (
  id text primary key,
  contract_version_id text not null references morphism.contract_versions(id) on delete cascade,
  mapping_rule_id text,
  question text not null,
  reason text not null,
  context_json text not null,
  response_schema_json text not null,
  sensitivity text not null,
  answer_json text,
  status text not null default 'open',
  created_by text not null references morphism.users(id),
  answered_by_label text,
  created_at text not null,
  answered_at text
);
create index clarification_contract_idx on morphism.clarification_items(contract_version_id, status, created_at);

create table morphism.approvals (
  id text primary key,
  contract_version_id text not null references morphism.contract_versions(id) on delete cascade,
  actor_id text not null references morphism.users(id),
  actor_role text not null,
  decision text not null,
  comment text not null,
  contract_checksum text not null,
  self_approval integer not null default 0,
  created_at text not null
);
create index approvals_contract_idx on morphism.approvals(contract_version_id, created_at);

create table morphism.auth_sessions (
  id text primary key,
  user_id text not null references morphism.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at text not null,
  created_at text not null,
  last_seen_at text not null
);
create index auth_sessions_expiry_idx on morphism.auth_sessions(expires_at);

create table morphism.executions (
  id text primary key,
  contract_version_id text not null references morphism.contract_versions(id),
  source_artifact_id text references morphism.source_artifacts(id),
  job_id text not null references morphism.jobs(id),
  status text not null,
  production integer not null default 0,
  output_format text not null,
  input_filename text not null,
  input_checksum text,
  output_checksum text,
  accepted_rows integer not null default 0,
  rejected_rows integer not null default 0,
  output_path text,
  report_json_path text,
  report_html_path text,
  lineage_path text,
  rejected_path text,
  error_json text,
  idempotency_key text unique,
  started_at text,
  completed_at text,
  expires_at text,
  trace_id text not null,
  created_by text not null references morphism.users(id),
  created_at text not null
);
create index executions_contract_created_idx on morphism.executions(contract_version_id, created_at);

create table morphism.integration_metadata (
  integration_id text primary key references morphism.adapters(id) on delete cascade,
  status text not null default 'active' check (status in ('active','archived')),
  setup_completed integer not null default 0,
  archived_by text references morphism.users(id) on delete set null,
  archived_at text,
  created_at text not null,
  updated_at text not null
);
create index integration_metadata_status_updated_idx on morphism.integration_metadata(status, updated_at);

create table morphism.integration_creation_drafts (
  id text primary key,
  integration_id text not null unique references morphism.adapters(id) on delete cascade,
  goal text not null default '',
  source_descriptor_json text,
  destination_descriptor_json text,
  source_artifact_id text references morphism.source_artifacts(id) on delete set null,
  target_schema_id text references morphism.target_schemas(id) on delete set null,
  context_rules_json text not null default '[]',
  current_step text not null default 'intent' check (current_step in ('intent','confirm','source','destination','context','build')),
  created_at text not null,
  updated_at text not null,
  completed_at text
);
create index integration_creation_drafts_updated_idx on morphism.integration_creation_drafts(updated_at);

create table morphism.integration_rules (
  id text primary key,
  integration_id text not null references morphism.adapters(id) on delete cascade,
  natural_language text not null,
  structured_json text,
  status text not null default 'draft' check (status in ('draft','active','needs_confirmation','archived')),
  origin text not null default 'user' check (origin in ('user','decision')),
  source_decision_id text,
  revision integer not null default 1 check (revision > 0),
  created_by text not null references morphism.users(id),
  created_at text not null,
  updated_at text not null
);
create index integration_rules_integration_status_idx on morphism.integration_rules(integration_id, status, updated_at);

create table morphism.integration_rule_snapshots (
  id text primary key,
  contract_version_id text not null references morphism.contract_versions(id) on delete cascade,
  rule_id text references morphism.integration_rules(id) on delete set null,
  rule_revision integer not null check (rule_revision > 0),
  normalized_json text not null,
  created_at text not null
);
create index integration_rule_snapshots_contract_idx on morphism.integration_rule_snapshots(contract_version_id, created_at);

create table morphism.integration_verification_runs (
  id text primary key,
  integration_id text not null references morphism.adapters(id) on delete cascade,
  contract_version_id text references morphism.contract_versions(id) on delete set null,
  contract_checksum text not null,
  kind text not null check (kind in ('local','live')),
  environment text check (environment in ('development','staging','production')),
  status text not null check (status in ('queued','running','passed','failed','cancelled')),
  summary_json text not null default '{}',
  created_by text not null references morphism.users(id),
  created_at text not null,
  updated_at text not null,
  completed_at text
);
create index integration_verification_runs_integration_created_idx on morphism.integration_verification_runs(integration_id, created_at);

insert into morphism.organisations(id, name, mode, policy_json, created_at, updated_at)
values ('org_local', 'Personal workspace', 'personal', '{}', current_timestamp::text, current_timestamp::text)
on conflict (id) do nothing;

insert into morphism.users(id, email, display_name, status, created_at)
values ('usr_local', 'owner@morphism.local', 'Local owner', 'active', current_timestamp::text)
on conflict (id) do nothing;

insert into morphism.memberships(organisation_id, user_id, role, raw_data_access, created_at)
values ('org_local', 'usr_local', 'owner', 1, current_timestamp::text)
on conflict (organisation_id, user_id) do nothing;

insert into morphism.system_state(key, value, updated_at)
values ('schema_version', '0010', current_timestamp::text)
on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;

do $$
declare
  table_name text;
begin
  for table_name in
    select tablename from pg_tables where schemaname = 'morphism'
  loop
    execute format('alter table morphism.%I enable row level security', table_name);
    execute format('revoke all on table morphism.%I from public, anon, authenticated', table_name);
    execute format('grant all on table morphism.%I to postgres, service_role', table_name);
  end loop;
end
$$;
