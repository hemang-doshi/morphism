-- Migration: fix execute_sql to properly escape backslash characters in string params
-- Without this, JSON strings containing backslashes (e.g. escaped paths, embedded JSON
-- in audit metadata) are corrupted when stored, causing hash chain mismatches and
-- verification summary corruption.

create or replace function morphism.execute_sql(
  query_text text,
  params     jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = morphism
as $$
declare
  substituted  text;
  param_count  int;
  i            int;
  param_val    jsonb;
  literal      text;
  result       jsonb;
  is_select    boolean;
  rows_affected int;
begin
  param_count := jsonb_array_length(coalesce(params, '[]'::jsonb));

  substituted := query_text;
  for i in 1 .. param_count loop
    param_val := params -> (i - 1);

    if param_val is null or param_val = 'null'::jsonb then
      literal := 'NULL';
    elsif jsonb_typeof(param_val) = 'number' then
      literal := param_val #>> '{}';
    elsif jsonb_typeof(param_val) = 'boolean' then
      literal := upper(param_val #>> '{}');
    else
      literal := 'E''' || 
        replace(
          replace(param_val #>> '{}', '\', '\\'), 
          '''', '\'''
        ) || '''';
    end if;

    substituted := regexp_replace(substituted, '\$' || i::text || '(?![0-9])', literal, 'g');
  end loop;

  is_select := lower(ltrim(substituted)) similar to '(select|with)%';

  if is_select then
    execute format(
      'select coalesce(jsonb_agg(row_to_json(t)), ''[]''::jsonb) from (%s) t',
      substituted
    ) into result;
    return coalesce(result, '[]'::jsonb);
  else
    execute substituted;
    get diagnostics rows_affected = row_count;
    return jsonb_build_object('changes', rows_affected);
  end if;
end;
$$;

revoke all on function morphism.execute_sql(text, jsonb) from public, anon, authenticated;
grant execute on function morphism.execute_sql(text, jsonb) to postgres, service_role;
