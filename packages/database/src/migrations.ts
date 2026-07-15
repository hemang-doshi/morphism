import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { morphismHome, openDatabase } from './index.js';

export function migrateDatabase(): string {
  const home = morphismHome();

  for (const directory of ['temp', 'retained', 'exports', 'logs']) {
    mkdirSync(resolve(home, directory), { recursive: true, mode: 0o700 });
  }

  const { sqlite } = openDatabase();
  sqlite.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS system_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','completed','failed','cancelled')),
      payload TEXT NOT NULL,
      progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
      cancellation_requested INTEGER NOT NULL DEFAULT 0,
      trace_id TEXT NOT NULL,
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS jobs_status_created_idx ON jobs(status, created_at);
    CREATE TABLE IF NOT EXISTS organisations (id TEXT PRIMARY KEY, name TEXT NOT NULL, mode TEXT NOT NULL, policy_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT, display_name TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS memberships (organisation_id TEXT NOT NULL REFERENCES organisations(id), user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL, raw_data_access INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, PRIMARY KEY(organisation_id, user_id));
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisations(id), name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', partner_name TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active', created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, archived_at TEXT);
    CREATE INDEX IF NOT EXISTS projects_org_status_idx ON projects(organisation_id, status, updated_at);
    CREATE TABLE IF NOT EXISTS adapters (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', active_draft_version_id TEXT, latest_published_version_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS adapters_project_idx ON adapters(project_id, updated_at);
    CREATE TABLE IF NOT EXISTS source_artifacts (id TEXT PRIMARY KEY, adapter_id TEXT NOT NULL REFERENCES adapters(id) ON DELETE CASCADE, filename TEXT NOT NULL, format TEXT NOT NULL, checksum TEXT NOT NULL, size_bytes INTEGER NOT NULL, row_count INTEGER, field_count INTEGER, selected_sheet TEXT, retention_mode TEXT NOT NULL DEFAULT 'temporary', encrypted_path TEXT, profile_json TEXT, status TEXT NOT NULL DEFAULT 'pending', error_json TEXT, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, expires_at TEXT);
    CREATE TABLE IF NOT EXISTS target_schemas (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisations(id), name TEXT NOT NULL, version INTEGER NOT NULL, schema_json TEXT NOT NULL, checksum TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, UNIQUE(organisation_id, name, version));
    CREATE TABLE IF NOT EXISTS contract_versions (id TEXT PRIMARY KEY, adapter_id TEXT NOT NULL REFERENCES adapters(id) ON DELETE CASCADE, semantic_version TEXT, status TEXT NOT NULL, contract_json TEXT NOT NULL, checksum TEXT, source_artifact_id TEXT REFERENCES source_artifacts(id), target_schema_id TEXT REFERENCES target_schemas(id), created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, published_at TEXT);
    CREATE INDEX IF NOT EXISTS contracts_adapter_status_idx ON contract_versions(adapter_id, status, created_at);
    CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisations(id), actor_id TEXT NOT NULL, action TEXT NOT NULL, subject_type TEXT NOT NULL, subject_id TEXT NOT NULL, metadata_json TEXT NOT NULL, previous_hash TEXT, event_hash TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mapping_memory (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisations(id), target_schema_id TEXT NOT NULL REFERENCES target_schemas(id), target_path TEXT NOT NULL, source_names_json TEXT NOT NULL, source_signature TEXT NOT NULL, transform_json TEXT NOT NULL, aliases_json TEXT NOT NULL DEFAULT '[]', approvals INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL, UNIQUE(organisation_id,target_schema_id,target_path,source_signature));
    CREATE INDEX IF NOT EXISTS mapping_memory_target_idx ON mapping_memory(organisation_id,target_schema_id,target_path);
    CREATE TABLE IF NOT EXISTS ai_provider_configs (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisations(id), provider TEXT NOT NULL, model TEXT NOT NULL, endpoint TEXT, encrypted_secret TEXT, config_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ai_provider_configs_org_idx ON ai_provider_configs(organisation_id,updated_at);
    CREATE TABLE IF NOT EXISTS ai_analysis_tasks (id TEXT PRIMARY KEY, adapter_id TEXT NOT NULL REFERENCES adapters(id) ON DELETE CASCADE, provider_config_id TEXT NOT NULL REFERENCES ai_provider_configs(id) ON DELETE CASCADE, preview_fingerprint TEXT NOT NULL, exclusions_json TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL CHECK(status IN ('queued','preparing_context','analyzing','retrying','completed','failed','cancelled')), stage TEXT NOT NULL, attempt_count INTEGER NOT NULL DEFAULT 0, retry_at TEXT, failure_code TEXT, failure_message TEXT, result_json TEXT, trace_id TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT);
    CREATE INDEX IF NOT EXISTS ai_analysis_tasks_status_updated_idx ON ai_analysis_tasks(status,updated_at);
    CREATE INDEX IF NOT EXISTS ai_analysis_tasks_adapter_idx ON ai_analysis_tasks(adapter_id,created_at);
    CREATE TABLE IF NOT EXISTS ai_calls (id TEXT PRIMARY KEY, organisation_id TEXT NOT NULL REFERENCES organisations(id), project_id TEXT REFERENCES projects(id) ON DELETE SET NULL, provider_config_id TEXT REFERENCES ai_provider_configs(id) ON DELETE SET NULL, task TEXT NOT NULL, prompt_template_version TEXT NOT NULL, context_fingerprint TEXT NOT NULL, response_fingerprint TEXT, token_estimate INTEGER NOT NULL, cost_estimate TEXT, status TEXT NOT NULL, metadata_json TEXT NOT NULL DEFAULT '{}', created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ai_calls_org_created_idx ON ai_calls(organisation_id,created_at);
    CREATE TABLE IF NOT EXISTS clarification_items (id TEXT PRIMARY KEY, contract_version_id TEXT NOT NULL REFERENCES contract_versions(id) ON DELETE CASCADE, mapping_rule_id TEXT, question TEXT NOT NULL, reason TEXT NOT NULL, context_json TEXT NOT NULL, response_schema_json TEXT NOT NULL, sensitivity TEXT NOT NULL, answer_json TEXT, status TEXT NOT NULL DEFAULT 'open', created_by TEXT NOT NULL REFERENCES users(id), answered_by_label TEXT, created_at TEXT NOT NULL, answered_at TEXT);
    CREATE INDEX IF NOT EXISTS clarification_contract_idx ON clarification_items(contract_version_id,status,created_at);
    CREATE TABLE IF NOT EXISTS approvals (id TEXT PRIMARY KEY, contract_version_id TEXT NOT NULL REFERENCES contract_versions(id) ON DELETE CASCADE, actor_id TEXT NOT NULL REFERENCES users(id), actor_role TEXT NOT NULL, decision TEXT NOT NULL, comment TEXT NOT NULL, contract_checksum TEXT NOT NULL, self_approval INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS approvals_contract_idx ON approvals(contract_version_id,created_at);
    CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON auth_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS executions (id TEXT PRIMARY KEY, contract_version_id TEXT NOT NULL REFERENCES contract_versions(id), source_artifact_id TEXT REFERENCES source_artifacts(id), job_id TEXT NOT NULL REFERENCES jobs(id), status TEXT NOT NULL, production INTEGER NOT NULL DEFAULT 0, output_format TEXT NOT NULL, input_filename TEXT NOT NULL, input_checksum TEXT, output_checksum TEXT, accepted_rows INTEGER NOT NULL DEFAULT 0, rejected_rows INTEGER NOT NULL DEFAULT 0, output_path TEXT, report_json_path TEXT, report_html_path TEXT, lineage_path TEXT, rejected_path TEXT, error_json TEXT, idempotency_key TEXT UNIQUE, started_at TEXT, completed_at TEXT, expires_at TEXT, trace_id TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS executions_contract_created_idx ON executions(contract_version_id,created_at);
    CREATE TABLE IF NOT EXISTS integration_metadata (integration_id TEXT PRIMARY KEY REFERENCES adapters(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived')), setup_completed INTEGER NOT NULL DEFAULT 0, archived_by TEXT REFERENCES users(id) ON DELETE SET NULL, archived_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS integration_metadata_status_updated_idx ON integration_metadata(status,updated_at);
    CREATE TABLE IF NOT EXISTS integration_creation_drafts (id TEXT PRIMARY KEY, integration_id TEXT NOT NULL UNIQUE REFERENCES adapters(id) ON DELETE CASCADE, goal TEXT NOT NULL DEFAULT '', source_descriptor_json TEXT, destination_descriptor_json TEXT, source_artifact_id TEXT REFERENCES source_artifacts(id) ON DELETE SET NULL, target_schema_id TEXT REFERENCES target_schemas(id) ON DELETE SET NULL, context_rules_json TEXT NOT NULL DEFAULT '[]', current_step TEXT NOT NULL DEFAULT 'intent' CHECK(current_step IN ('intent','confirm','source','destination','context','build')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT);
    CREATE INDEX IF NOT EXISTS integration_creation_drafts_updated_idx ON integration_creation_drafts(updated_at);
    CREATE TABLE IF NOT EXISTS integration_rules (id TEXT PRIMARY KEY, integration_id TEXT NOT NULL REFERENCES adapters(id) ON DELETE CASCADE, natural_language TEXT NOT NULL, structured_json TEXT, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','needs_confirmation','archived')), origin TEXT NOT NULL DEFAULT 'user' CHECK(origin IN ('user','decision')), source_decision_id TEXT, revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0), created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS integration_rules_integration_status_idx ON integration_rules(integration_id,status,updated_at);
    CREATE TABLE IF NOT EXISTS integration_rule_snapshots (id TEXT PRIMARY KEY, contract_version_id TEXT NOT NULL REFERENCES contract_versions(id) ON DELETE CASCADE, rule_id TEXT REFERENCES integration_rules(id) ON DELETE SET NULL, rule_revision INTEGER NOT NULL CHECK(rule_revision > 0), normalized_json TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS integration_rule_snapshots_contract_idx ON integration_rule_snapshots(contract_version_id,created_at);
    CREATE TABLE IF NOT EXISTS integration_verification_runs (id TEXT PRIMARY KEY, integration_id TEXT NOT NULL REFERENCES adapters(id) ON DELETE CASCADE, contract_version_id TEXT REFERENCES contract_versions(id) ON DELETE SET NULL, contract_checksum TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('local','live')), environment TEXT CHECK(environment IN ('development','staging','production')), status TEXT NOT NULL CHECK(status IN ('queued','running','passed','failed','cancelled')), summary_json TEXT NOT NULL DEFAULT '{}', created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT);
    CREATE INDEX IF NOT EXISTS integration_verification_runs_integration_created_idx ON integration_verification_runs(integration_id,created_at);
    INSERT OR IGNORE INTO integration_metadata(integration_id,status,setup_completed,created_at,updated_at)
      SELECT a.id,'active',CASE WHEN cv.target_schema_id IS NOT NULL AND EXISTS(SELECT 1 FROM source_artifacts s WHERE s.adapter_id=a.id AND s.status='ready') THEN 1 ELSE 0 END,a.created_at,a.updated_at
      FROM adapters a LEFT JOIN contract_versions cv ON cv.id=a.active_draft_version_id;
    INSERT OR IGNORE INTO organisations(id,name,mode,policy_json,created_at,updated_at) VALUES ('org_local','Personal workspace','personal','{}',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
    INSERT OR IGNORE INTO users(id,email,display_name,status,created_at) VALUES ('usr_local','owner@morphism.local','Local owner','active',CURRENT_TIMESTAMP);
    INSERT OR IGNORE INTO memberships(organisation_id,user_id,role,raw_data_access,created_at) VALUES ('org_local','usr_local','owner',1,CURRENT_TIMESTAMP);
    UPDATE ai_provider_configs
    SET model='gemini-3.5-flash', updated_at=CURRENT_TIMESTAMP
    WHERE provider='gemini' AND model='gemini-2.5-flash';
    UPDATE ai_provider_configs
    SET config_json=json_remove(config_json, '$.maxTokens', '$.timeoutMs'), updated_at=CURRENT_TIMESTAMP
    WHERE json_type(config_json, '$.maxTokens') IS NOT NULL OR json_type(config_json, '$.timeoutMs') IS NOT NULL;
    UPDATE clarification_items
    SET reason='Provider identified missing context: ' || question
    WHERE reason='Morphism needs an explicit answer before it can safely complete this mapping.';
    DELETE FROM clarification_items
    WHERE status='open'
      AND question LIKE 'Confirm the mapping for %: the selected semantic intent is inconsistent';
    INSERT INTO system_state(key,value,updated_at) VALUES ('schema_version','0010',CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value='0010', updated_at=CURRENT_TIMESTAMP;
    COMMIT;
  `);
  sqlite.close();
  return home;
}
