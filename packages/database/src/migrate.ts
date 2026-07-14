import { queryGet } from './client.js';

const row = await queryGet("SELECT value FROM system_state WHERE key = 'schema_version'") as
  | { value: string }
  | undefined;

if (!row) {
  console.error(
    'Supabase schema not initialized. Run `supabase db push` or apply migrations from supabase/migrations/ before starting the application.',
  );
  process.exitCode = 1;
} else {
  console.log(`Morphism database ready (schema version: ${row.value})`);
}
