import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  createAdapter,
  createAIAnalysisTask,
  createProject,
  failUnfinishedAIAnalysisTasksOnRestart,
  getAIAnalysisTask,
  migrateDatabase,
  saveAIProviderConfig,
} from '@morphism/database';
import { afterEach, describe, expect, it } from 'vitest';

import { AI_ANALYSIS_TASK_DEADLINE_MS, AIAnalysisTaskManager } from './ai-analysis.js';

const homes: string[] = [];

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

function setupTask() {
  const home = mkdtempSync(join(tmpdir(), 'morphism-ai-analysis-'));
  homes.push(home);
  process.env.MORPHISM_HOME = home;
  migrateDatabase();
  const project = createProject({ name: 'AI analysis' });
  const adapter = createAdapter(project.id, { name: 'Mappings' })!;
  const provider = saveAIProviderConfig({
    provider: 'gemini',
    model: 'gemini-3.5-flash',
    config: { privacyAcknowledged: true, retentionWarning: 'Synthetic test.' },
  });
  return createAIAnalysisTask({
    adapterId: adapter.id,
    providerConfigId: provider.id,
    previewFingerprint: 'sha256:approved-preview',
    exclusions: { excludedFields: ['secret'] },
    traceId: 'trc_test',
  });
}

async function waitForTerminal(taskId: string) {
  for (let index = 0; index < 50; index += 1) {
    const task = getAIAnalysisTask(taskId)!;
    if (['completed', 'failed', 'cancelled'].includes(task.status)) return task;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  throw new Error('task did not become terminal');
}

describe('AI analysis task lifecycle', () => {
  it('completes a persisted task without storing credentials', async () => {
    const task = setupTask();
    const manager = new AIAnalysisTaskManager(async () => ({ proposals: [], clarifications: [] }));
    manager.start(task.id);

    await expect(waitForTerminal(task.id)).resolves.toMatchObject({
      status: 'completed',
      attemptCount: 1,
      result: { proposals: [], clarifications: [] },
    });
    expect(JSON.stringify(getAIAnalysisTask(task.id))).not.toContain('apiKey');
  });

  it('retries a rate-limited provider attempt and honours retry timing', async () => {
    const task = setupTask();
    let calls = 0;
    const waits: number[] = [];
    const manager = new AIAnalysisTaskManager(
      async () => {
        calls += 1;
        if (calls === 1)
          throw Object.assign(new Error('rate limited'), {
            statusCode: 429,
            responseHeaders: { 'retry-after': '0.007' },
          });
        return { proposals: [] };
      },
      Date.now,
      async (delayMs) => {
        waits.push(delayMs);
        return true;
      },
    );
    manager.start(task.id);

    await expect(waitForTerminal(task.id)).resolves.toMatchObject({
      status: 'completed',
      attemptCount: 2,
    });
    expect(waits).toEqual([7]);
  });

  it('cancels an active request and never writes a completed result afterwards', async () => {
    const task = setupTask();
    const manager = new AIAnalysisTaskManager(
      async ({ signal }) =>
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
        ),
    );
    manager.start(task.id);
    for (let index = 0; index < 50 && getAIAnalysisTask(task.id)?.status === 'queued'; index += 1)
      await new Promise((resolve) => setTimeout(resolve, 1));

    expect(manager.cancel(task.id)).toMatchObject({ status: 'cancelled' });
    await expect(waitForTerminal(task.id)).resolves.toMatchObject({
      status: 'cancelled',
      result: null,
    });
  });

  it('fails expired and restart-interrupted tasks with safe diagnostic codes', async () => {
    const expired = setupTask();
    const manager = new AIAnalysisTaskManager(
      async () => ({ impossible: true }),
      () => new Date(expired.createdAt).getTime() + AI_ANALYSIS_TASK_DEADLINE_MS + 1,
    );
    manager.start(expired.id);
    await expect(waitForTerminal(expired.id)).resolves.toMatchObject({
      status: 'failed',
      failureCode: 'TASK_DEADLINE_EXCEEDED',
    });

    const interrupted = setupTask();
    expect(failUnfinishedAIAnalysisTasksOnRestart()).toBe(1);
    expect(getAIAnalysisTask(interrupted.id)).toMatchObject({
      status: 'failed',
      failureCode: 'API_RESTARTED',
    });
  });

  it('redacts malformed and rejected provider failures', async () => {
    const task = setupTask();
    const manager = new AIAnalysisTaskManager(async () => {
      throw Object.assign(new Error('unknown source CUSTOMER_INTERNAL_SECRET'), { statusCode: 400 });
    });
    manager.start(task.id);

    await expect(waitForTerminal(task.id)).resolves.toMatchObject({
      status: 'failed',
      failureCode: 'PROVIDER_REQUEST_REJECTED',
      failureMessage: 'Provider rejected the mapping request. Check the configured model and API access.',
    });
    expect(getAIAnalysisTask(task.id)?.failureMessage).not.toContain('CUSTOMER_INTERNAL_SECRET');
  });
});
