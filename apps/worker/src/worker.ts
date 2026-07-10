import { openDatabase } from '@morphism/database';

const { sqlite } = openDatabase();
sqlite.prepare(`UPDATE jobs SET status = 'failed', error = 'Interrupted by worker restart', updated_at = ? WHERE status = 'running'`).run(new Date().toISOString());

console.log('Morphism worker ready · concurrency 1 · local SQLite queue');

const timer = setInterval(() => {
  const job = sqlite.prepare(`SELECT id FROM jobs WHERE status = 'queued' ORDER BY created_at LIMIT 1`).get() as { id: string } | undefined;
  if (job) {
    sqlite.prepare(`UPDATE jobs SET status = 'failed', error = 'No handler registered for this job type', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), job.id);
  }
}, 1_000);

function shutdown() {
  clearInterval(timer);
  sqlite.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
