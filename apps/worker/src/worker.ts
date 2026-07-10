import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { contractSchema, type Contract } from '@morphism/contract';
import { appendAudit, openDatabase, workspaceRoot } from '@morphism/database';
import { executeBuffer } from '@morphism/executor';
import { parseSource } from '@morphism/parsers';
import { profileDataset } from '@morphism/profiler';
import { encryptRetainedBytes, masterKeyFromEnvironment } from '@morphism/security';

const { sqlite } = openDatabase();
sqlite
  .prepare(
    "UPDATE jobs SET status='failed',error='Interrupted by worker restart',updated_at=? WHERE status='running'",
  )
  .run(new Date().toISOString());
sqlite
  .prepare(
    "UPDATE executions SET status='failed',error_json=?,completed_at=? WHERE status='running'",
  )
  .run(
    JSON.stringify({ code: 'WORKER_RESTARTED', message: 'Execution was interrupted by restart.' }),
    new Date().toISOString(),
  );

console.log('Morphism worker ready · concurrency 1 · local SQLite queue');

let working = false;
let lastCleanup = 0;
const timer = setInterval(() => {
  if (!working) {
    cleanupExpiredArtifacts();
    void processNextJob();
  }
}, 250);

async function processNextJob() {
  const job = sqlite
    .prepare(
      "SELECT id,type,payload,cancellation_requested FROM jobs WHERE status='queued' ORDER BY created_at LIMIT 1",
    )
    .get() as
    { id: string; type: string; payload: string; cancellation_requested: number } | undefined;
  if (!job) return;
  working = true;
  if (job.cancellation_requested) {
    finishCancelled(job.id, JSON.parse(job.payload) as { executionId?: string });
    working = false;
    return;
  }
  const timestamp = new Date().toISOString();
  sqlite
    .prepare(
      "UPDATE jobs SET status='running',progress=5,updated_at=? WHERE id=? AND status='queued'",
    )
    .run(timestamp, job.id);
  try {
    if (job.type === 'profile_source') await profileSource(job.id, JSON.parse(job.payload));
    else if (job.type === 'execute_contract')
      await executeContract(job.id, JSON.parse(job.payload));
    else throw new Error(`Unsupported job type: ${job.type}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Worker job failed.';
    sqlite
      .prepare("UPDATE jobs SET status='failed',error=?,updated_at=? WHERE id=?")
      .run(message, new Date().toISOString(), job.id);
  } finally {
    working = false;
  }
}

async function profileSource(
  jobId: string,
  payload: {
    sourceId: string;
    tempPath: string;
    mimeType: string;
    selectedSheet?: string;
    retain: boolean;
  },
) {
  try {
    const source = sqlite
      .prepare('SELECT filename FROM source_artifacts WHERE id=?')
      .get(payload.sourceId) as {
      filename: string;
    };
    const bytes = readFileSync(payload.tempPath);
    progress(jobId, 20);
    const parsed = await parseSource(bytes, {
      fileName: source.filename,
      mimeType: payload.mimeType,
      ...(payload.selectedSheet ? { selectedSheet: payload.selectedSheet } : {}),
    });
    const profile = profileDataset(parsed);
    let encryptedPath: string | null = null;
    if (payload.retain) {
      const key = masterKeyFromEnvironment();
      if (!key) throw new Error('Retention key became unavailable before the job completed.');
      encryptedPath = resolve(workspaceRoot(), '.morphism', 'retained', `${payload.sourceId}.enc`);
      writeFileSync(encryptedPath, encryptRetainedBytes(bytes, key), { flag: 'wx', mode: 0o600 });
    }
    sqlite
      .prepare(
        "UPDATE source_artifacts SET row_count=?,field_count=?,selected_sheet=?,profile_json=?,status='ready',encrypted_path=?,expires_at=NULL WHERE id=?",
      )
      .run(
        profile.rowCount,
        profile.fieldCount,
        parsed.selectedSheet ?? payload.selectedSheet ?? null,
        JSON.stringify(profile),
        encryptedPath,
        payload.sourceId,
      );
    sqlite
      .prepare("UPDATE jobs SET status='completed',progress=100,updated_at=? WHERE id=?")
      .run(new Date().toISOString(), jobId);
  } catch (error) {
    const safe = {
      code: error instanceof Error && 'code' in error ? String(error.code) : 'PROFILE_FAILED',
      message: error instanceof Error ? error.message : 'Source profiling failed.',
    };
    sqlite
      .prepare("UPDATE source_artifacts SET status='failed',error_json=? WHERE id=?")
      .run(JSON.stringify(safe), payload.sourceId);
    sqlite
      .prepare("UPDATE jobs SET status='failed',error=?,updated_at=? WHERE id=?")
      .run(safe.message, new Date().toISOString(), jobId);
  } finally {
    try {
      unlinkSync(payload.tempPath);
    } catch {
      /* already removed */
    }
  }
}

async function executeContract(
  jobId: string,
  payload: {
    executionId: string;
    inputPath: string;
    mimeType: string;
    selectedSheet?: string;
    outputFormat: 'json' | 'ndjson' | 'csv';
    includeLineage: boolean;
  },
) {
  const execution = sqlite
    .prepare(
      'SELECT e.*,cv.contract_json FROM executions e JOIN contract_versions cv ON cv.id=e.contract_version_id WHERE e.id=?',
    )
    .get(payload.executionId) as Record<string, unknown> | undefined;
  if (!execution) throw new Error('Execution record disappeared before the worker claimed it.');
  const startedAt = new Date().toISOString();
  sqlite
    .prepare("UPDATE executions SET status='running',started_at=? WHERE id=?")
    .run(startedAt, payload.executionId);
  try {
    const bytes = readFileSync(payload.inputPath);
    const contract = contractSchema.parse(JSON.parse(String(execution.contract_json))) as Contract;
    const result = await executeBuffer(
      contract,
      bytes,
      {
        fileName: String(execution.input_filename),
        mimeType: payload.mimeType,
        ...(payload.selectedSheet ? { selectedSheet: payload.selectedSheet } : {}),
      },
      {
        outputFormat: payload.outputFormat,
        includeLineage: payload.includeLineage,
        shouldCancel: () => cancelled(jobId),
        onProgress: (value) => progress(jobId, value),
      },
    );
    if (result.status === 'cancelled') {
      finishCancelled(jobId, payload);
      return;
    }
    const directory = resolve(workspaceRoot(), '.morphism', 'exports', payload.executionId);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const outputPath = resolve(directory, `output.${payload.outputFormat}`);
    const reportJsonPath = resolve(directory, 'report.json');
    const reportHtmlPath = resolve(directory, 'report.html');
    const rejectedPath = resolve(directory, 'rejected.input.json');
    const lineagePath = payload.includeLineage ? resolve(directory, 'lineage.ndjson') : null;
    atomicWrite(outputPath, result.output);
    atomicWrite(reportJsonPath, result.reportJson);
    atomicWrite(reportHtmlPath, result.reportHtml);
    atomicWrite(rejectedPath, result.rejectedInput);
    if (lineagePath && result.lineageSidecar) atomicWrite(lineagePath, result.lineageSidecar);
    const completedAt = new Date().toISOString();
    const error =
      result.status === 'failed'
        ? { code: 'EXECUTION_BLOCKED', message: 'Failure policy or reconciliation blocked output.' }
        : null;
    sqlite
      .prepare(
        'UPDATE executions SET status=?,input_checksum=?,output_checksum=?,accepted_rows=?,rejected_rows=?,output_path=?,report_json_path=?,report_html_path=?,lineage_path=?,rejected_path=?,error_json=?,completed_at=? WHERE id=?',
      )
      .run(
        result.status,
        result.report.inputChecksum,
        result.report.outputChecksum,
        result.report.acceptedRows,
        result.report.rejectedRows,
        outputPath,
        reportJsonPath,
        reportHtmlPath,
        lineagePath,
        rejectedPath,
        error ? JSON.stringify(error) : null,
        completedAt,
        payload.executionId,
      );
    sqlite
      .prepare('UPDATE jobs SET status=?,progress=100,error=?,updated_at=? WHERE id=?')
      .run(result.status, error?.message ?? null, completedAt, jobId);
    appendAudit(
      `execution.${result.status}`,
      'execution',
      payload.executionId,
      {
        acceptedRows: result.report.acceptedRows,
        rejectedRows: result.report.rejectedRows,
        inputChecksum: result.report.inputChecksum,
        contractChecksum: result.report.contractChecksum,
        outputChecksum: result.report.outputChecksum,
      },
      String(execution.created_by),
    );
    unlinkQuietly(payload.inputPath);
  } catch (error) {
    const safe = {
      code: error instanceof Error && 'code' in error ? String(error.code) : 'EXECUTION_FAILED',
      message: error instanceof Error ? error.message : 'Execution failed.',
    };
    const completedAt = new Date().toISOString();
    const directory = resolve(workspaceRoot(), '.morphism', 'exports', payload.executionId);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const retainedInputPath = resolve(directory, 'failed.input');
    try {
      renameSync(payload.inputPath, retainedInputPath);
    } catch {
      /* the input may already have been removed by cancellation */
    }
    sqlite
      .prepare(
        "UPDATE executions SET status='failed',rejected_path=?,error_json=?,completed_at=? WHERE id=?",
      )
      .run(retainedInputPath, JSON.stringify(safe), completedAt, payload.executionId);
    sqlite
      .prepare("UPDATE jobs SET status='failed',error=?,updated_at=? WHERE id=?")
      .run(safe.message, completedAt, jobId);
    appendAudit(
      'execution.failed',
      'execution',
      payload.executionId,
      { errorCode: safe.code },
      String(execution.created_by),
    );
  }
}

function finishCancelled(jobId: string, payload: { executionId?: string; inputPath?: string }) {
  const timestamp = new Date().toISOString();
  sqlite
    .prepare("UPDATE jobs SET status='cancelled',progress=100,updated_at=? WHERE id=?")
    .run(timestamp, jobId);
  if (payload.executionId) {
    sqlite
      .prepare("UPDATE executions SET status='cancelled',completed_at=? WHERE id=?")
      .run(timestamp, payload.executionId);
    const execution = sqlite
      .prepare('SELECT created_by FROM executions WHERE id=?')
      .get(payload.executionId) as { created_by: string } | undefined;
    if (execution)
      appendAudit(
        'execution.cancelled',
        'execution',
        payload.executionId,
        {},
        execution.created_by,
      );
  }
  if (payload.inputPath) unlinkQuietly(payload.inputPath);
}
function cleanupExpiredArtifacts() {
  const timestamp = Date.now();
  if (timestamp - lastCleanup < 60_000) return;
  lastCleanup = timestamp;
  const expired = sqlite
    .prepare(
      "SELECT e.id,e.output_path,e.report_json_path,e.report_html_path,e.lineage_path,e.rejected_path,e.created_by,j.payload FROM executions e JOIN jobs j ON j.id=e.job_id WHERE e.expires_at<? AND e.status NOT IN ('queued','running') AND (e.output_path IS NOT NULL OR e.report_json_path IS NOT NULL OR e.report_html_path IS NOT NULL OR e.lineage_path IS NOT NULL OR e.rejected_path IS NOT NULL)",
    )
    .all(new Date(timestamp).toISOString()) as Record<string, unknown>[];
  for (const execution of expired) {
    for (const path of [
      execution.output_path,
      execution.report_json_path,
      execution.report_html_path,
      execution.lineage_path,
      execution.rejected_path,
    ])
      if (path) unlinkQuietly(String(path));
    try {
      const payload = JSON.parse(String(execution.payload)) as { inputPath?: string };
      if (payload.inputPath) unlinkQuietly(payload.inputPath);
    } catch {
      /* malformed historical job payload */
    }
    sqlite
      .prepare(
        'UPDATE executions SET output_path=NULL,report_json_path=NULL,report_html_path=NULL,lineage_path=NULL,rejected_path=NULL WHERE id=?',
      )
      .run(String(execution.id));
    appendAudit(
      'execution.artifacts_expired',
      'execution',
      String(execution.id),
      {},
      String(execution.created_by),
    );
  }
}
function cancelled(jobId: string): boolean {
  return Boolean(
    (
      sqlite.prepare('SELECT cancellation_requested FROM jobs WHERE id=?').get(jobId) as {
        cancellation_requested: number;
      }
    ).cancellation_requested,
  );
}
function progress(jobId: string, value: number) {
  sqlite
    .prepare('UPDATE jobs SET progress=?,updated_at=? WHERE id=?')
    .run(Math.min(99, Math.max(0, value)), new Date().toISOString(), jobId);
}
function atomicWrite(path: string, contents: Buffer) {
  const temporary = `${path}.tmp`;
  writeFileSync(temporary, contents, { mode: 0o600 });
  renameSync(temporary, path);
}
function unlinkQuietly(path: string) {
  try {
    unlinkSync(path);
  } catch {
    /* already removed */
  }
}
function shutdown() {
  clearInterval(timer);
  sqlite.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
