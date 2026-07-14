import { readdirSync, statSync, unlinkSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import { resolve } from 'node:path';

import { morphismHome, openDatabase } from './index.js';

const runtimeInputPattern =
  /^(?:(?:upload|execution|rerun)_[0-9a-f-]+(?:\.json)?|export_[0-9a-f-]+\.zip)$/i;

export function cleanupExpiredRuntimeTempInputs(
  maxAgeMs = 24 * 60 * 60 * 1000,
): { removed: number } {
  const tempDirectory = resolve(morphismHome(), 'temp');
  const referenced = new Set<string>();
  const { sqlite } = openDatabase();
  try {
    const jobs = sqlite
      .prepare("SELECT payload FROM jobs WHERE status IN ('queued','running')")
      .all() as Array<{ payload: string }>;
    for (const job of jobs) {
      try {
        const payload = JSON.parse(job.payload) as { inputPath?: unknown; tempPath?: unknown };
        if (typeof payload.inputPath === 'string') referenced.add(resolve(payload.inputPath));
        if (typeof payload.tempPath === 'string') referenced.add(resolve(payload.tempPath));
      } catch {
        // A malformed active payload is left for the worker's normal failure handling.
      }
    }
    const retained = sqlite
      .prepare('SELECT encrypted_path FROM source_artifacts WHERE encrypted_path IS NOT NULL')
      .all() as Array<{ encrypted_path: string }>;
    for (const source of retained) referenced.add(resolve(source.encrypted_path));
  } finally {
    sqlite.close();
  }

  let removed = 0;
  let entries: Dirent<string>[];
  try {
    entries = readdirSync(tempDirectory, { withFileTypes: true });
  } catch {
    return { removed };
  }
  const cutoff = Date.now() - maxAgeMs;
  for (const entry of entries) {
    if (!entry.isFile() || !runtimeInputPattern.test(entry.name)) continue;
    const path = resolve(tempDirectory, entry.name);
    if (referenced.has(path)) continue;
    try {
      if (statSync(path).mtimeMs > cutoff) continue;
      unlinkSync(path);
      removed += 1;
    } catch {
      // A worker may claim or delete a file while startup cleanup is inspecting it.
    }
  }
  return { removed };
}
