do $$
declare
  table_name text;
begin
  for table_name in
    select tablename from pg_tables where schemaname = 'morphism'
  loop
    execute format(
      'create policy "server_role_full_access" on morphism.%I for all to service_role using (true) with check (true)',
      table_name
    );
  end loop;
end
$$;

create index adapters_active_draft_version_idx on morphism.adapters(active_draft_version_id);
create index adapters_latest_published_version_idx on morphism.adapters(latest_published_version_id);
create index ai_analysis_tasks_created_by_idx on morphism.ai_analysis_tasks(created_by);
create index ai_analysis_tasks_provider_config_idx on morphism.ai_analysis_tasks(provider_config_id);
create index ai_calls_created_by_idx on morphism.ai_calls(created_by);
create index ai_calls_project_idx on morphism.ai_calls(project_id);
create index ai_calls_provider_config_idx on morphism.ai_calls(provider_config_id);
create index approvals_actor_idx on morphism.approvals(actor_id);
create index audit_events_organisation_idx on morphism.audit_events(organisation_id);
create index auth_sessions_user_idx on morphism.auth_sessions(user_id);
create index clarification_items_created_by_idx on morphism.clarification_items(created_by);
create index contract_versions_created_by_idx on morphism.contract_versions(created_by);
create index contract_versions_source_artifact_idx on morphism.contract_versions(source_artifact_id);
create index contract_versions_target_schema_idx on morphism.contract_versions(target_schema_id);
create index executions_created_by_idx on morphism.executions(created_by);
create index executions_job_idx on morphism.executions(job_id);
create index executions_source_artifact_idx on morphism.executions(source_artifact_id);
create index integration_creation_drafts_source_idx on morphism.integration_creation_drafts(source_artifact_id);
create index integration_creation_drafts_target_idx on morphism.integration_creation_drafts(target_schema_id);
create index integration_metadata_archived_by_idx on morphism.integration_metadata(archived_by);
create index integration_rule_snapshots_rule_idx on morphism.integration_rule_snapshots(rule_id);
create index integration_rules_created_by_idx on morphism.integration_rules(created_by);
create index integration_verification_contract_idx on morphism.integration_verification_runs(contract_version_id);
create index integration_verification_created_by_idx on morphism.integration_verification_runs(created_by);
create index mapping_memory_target_schema_idx on morphism.mapping_memory(target_schema_id);
create index memberships_user_idx on morphism.memberships(user_id);
create index projects_created_by_idx on morphism.projects(created_by);
create index source_artifacts_adapter_idx on morphism.source_artifacts(adapter_id);
create index source_artifacts_created_by_idx on morphism.source_artifacts(created_by);
create index target_schemas_created_by_idx on morphism.target_schemas(created_by);
