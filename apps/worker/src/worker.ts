import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { openDatabase, workspaceRoot } from '@morphism/database';
import { parseSource } from '@morphism/parsers';
import { profileDataset } from '@morphism/profiler';
import { encryptRetainedBytes, masterKeyFromEnvironment } from '@morphism/security';

const { sqlite } = openDatabase();
sqlite.prepare(`UPDATE jobs SET status = 'failed', error = 'Interrupted by worker restart', updated_at = ? WHERE status = 'running'`).run(new Date().toISOString());

console.log('Morphism worker ready · concurrency 1 · local SQLite queue');

let working = false;
const timer = setInterval(() => { if (!working) void processNextJob(); }, 250);

async function processNextJob() {
  const job = sqlite.prepare(`SELECT id,type,payload FROM jobs WHERE status = 'queued' ORDER BY created_at LIMIT 1`).get() as { id: string; type: string; payload: string } | undefined; if (!job) return;
  working = true; const timestamp = new Date().toISOString(); sqlite.prepare(`UPDATE jobs SET status='running',progress=5,updated_at=? WHERE id=? AND status='queued'`).run(timestamp, job.id);
  if (job.type !== 'profile_source') { sqlite.prepare(`UPDATE jobs SET status='failed',error='Unsupported job type',updated_at=? WHERE id=?`).run(new Date().toISOString(), job.id); working = false; return; }
  const payload = JSON.parse(job.payload) as { sourceId: string; tempPath: string; mimeType: string; selectedSheet?: string; retain: boolean };
  try {
    const source = sqlite.prepare('SELECT filename FROM source_artifacts WHERE id=?').get(payload.sourceId) as { filename: string }; const bytes = readFileSync(payload.tempPath);
    sqlite.prepare('UPDATE jobs SET progress=20,updated_at=? WHERE id=?').run(new Date().toISOString(), job.id);
    const parsed = await parseSource(bytes, { fileName: source.filename, mimeType: payload.mimeType, ...(payload.selectedSheet ? { selectedSheet: payload.selectedSheet } : {}) }); const profile = profileDataset(parsed);
    let encryptedPath: string | null = null; if (payload.retain) { const key = masterKeyFromEnvironment(); if (!key) throw new Error('Retention key became unavailable before the job completed.'); encryptedPath = resolve(workspaceRoot(), '.morphism', 'retained', `${payload.sourceId}.enc`); writeFileSync(encryptedPath, encryptRetainedBytes(bytes, key), { flag: 'wx', mode: 0o600 }); }
    sqlite.prepare("UPDATE source_artifacts SET row_count=?,field_count=?,selected_sheet=?,profile_json=?,status='ready',encrypted_path=?,expires_at=NULL WHERE id=?").run(profile.rowCount, profile.fieldCount, parsed.selectedSheet ?? payload.selectedSheet ?? null, JSON.stringify(profile), encryptedPath, payload.sourceId);
    sqlite.prepare("UPDATE jobs SET status='completed',progress=100,updated_at=? WHERE id=?").run(new Date().toISOString(), job.id);
  } catch (error) {
    const safe = { code: error instanceof Error && 'code' in error ? String(error.code) : 'PROFILE_FAILED', message: error instanceof Error ? error.message : 'Source profiling failed.' };
    sqlite.prepare("UPDATE source_artifacts SET status='failed',error_json=? WHERE id=?").run(JSON.stringify(safe), payload.sourceId); sqlite.prepare("UPDATE jobs SET status='failed',error=?,updated_at=? WHERE id=?").run(safe.message, new Date().toISOString(), job.id);
  } finally { try { unlinkSync(payload.tempPath); } catch { /* already removed */ } working = false; }
}

function shutdown() {
  clearInterval(timer);
  sqlite.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
