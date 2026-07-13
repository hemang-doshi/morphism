import {
  cancelAIAnalysisTask,
  getAIAnalysisTask,
  type AIAnalysisTaskRecord,
  updateAIAnalysisTask,
} from '@morphism/database';

export const AI_ANALYSIS_MAX_ATTEMPTS = 3;
export const AI_ANALYSIS_ATTEMPT_DEADLINE_MS = 120_000;
export const AI_ANALYSIS_TASK_DEADLINE_MS = 10 * 60_000;

type Failure = {
  code: string;
  message: string;
  transient: boolean;
  retryAfterMs?: number;
};
export type AIAnalysisExecutor = (input: {
  task: AIAnalysisTaskRecord;
  attempt: number;
  signal: AbortSignal;
}) => Promise<unknown>;

export class AIAnalysisTaskManager {
  private readonly controllers = new Map<string, AbortController>();

  constructor(
    private readonly execute: AIAnalysisExecutor,
    private readonly clock: () => number = Date.now,
    private readonly wait: (delayMs: number, signal: AbortSignal) => Promise<boolean> = waitForRetry,
  ) {}

  start(taskId: string): void {
    void this.run(taskId);
  }

  cancel(taskId: string): AIAnalysisTaskRecord | undefined {
    const task = cancelAIAnalysisTask(taskId);
    this.controllers.get(taskId)?.abort(new DOMException('AI analysis was cancelled.', 'AbortError'));
    return task;
  }

  private async run(taskId: string): Promise<void> {
    const initial = getAIAnalysisTask(taskId);
    if (!initial || !isActive(initial.status) || this.controllers.has(taskId)) return;
    const taskController = new AbortController();
    this.controllers.set(taskId, taskController);
    try {
      updateAIAnalysisTask(taskId, { status: 'preparing_context', stage: 'preparing_context' });
      for (let attempt = initial.attemptCount + 1; attempt <= AI_ANALYSIS_MAX_ATTEMPTS; attempt += 1) {
        const current = getAIAnalysisTask(taskId);
        if (!current || current.status === 'cancelled') return;
        const remaining = taskDeadlineRemaining(current.createdAt, this.clock());
        if (remaining <= 0) {
          this.fail(taskId, {
            code: 'TASK_DEADLINE_EXCEEDED',
            message: 'AI analysis did not finish before the task deadline.',
            transient: false,
          });
          return;
        }
        updateAIAnalysisTask(taskId, {
          status: 'analyzing',
          stage: 'analyzing',
          attemptCount: attempt,
          retryAt: null,
        });
        const signal = anySignal([
          taskController.signal,
          AbortSignal.timeout(Math.min(AI_ANALYSIS_ATTEMPT_DEADLINE_MS, remaining)),
          AbortSignal.timeout(remaining),
        ]);
        try {
          const fresh = getAIAnalysisTask(taskId);
          if (!fresh || fresh.status === 'cancelled') return;
          const result = await this.execute({ task: fresh, attempt, signal });
          if (getAIAnalysisTask(taskId)?.status === 'cancelled') return;
          updateAIAnalysisTask(taskId, {
            status: 'completed',
            stage: 'completed',
            retryAt: null,
            failureCode: null,
            failureMessage: null,
            result,
            completedAt: new Date(this.clock()).toISOString(),
          });
          return;
        } catch (error) {
          if (getAIAnalysisTask(taskId)?.status === 'cancelled' || taskController.signal.aborted)
            return;
          const failure = classifyFailure(error);
          if (!failure.transient || attempt >= AI_ANALYSIS_MAX_ATTEMPTS) {
            this.fail(taskId, failure);
            return;
          }
          const retryAfterMs = failure.retryAfterMs ?? retryDelayMs(attempt);
          const retryAt = new Date(this.clock() + retryAfterMs).toISOString();
          updateAIAnalysisTask(taskId, {
            status: 'retrying',
            stage: 'retrying',
            retryAt,
            failureCode: failure.code,
            failureMessage: failure.message,
          });
          if (!(await this.wait(retryAfterMs, taskController.signal))) return;
        }
      }
    } catch {
      this.fail(taskId, {
        code: 'TASK_ORCHESTRATION_FAILED',
        message: 'AI analysis could not be completed.',
        transient: false,
      });
    } finally {
      this.controllers.delete(taskId);
    }
  }

  private fail(taskId: string, failure: Failure): void {
    if (getAIAnalysisTask(taskId)?.status === 'cancelled') return;
    updateAIAnalysisTask(taskId, {
      status: 'failed',
      stage: 'failed',
      retryAt: null,
      failureCode: failure.code,
      failureMessage: failure.message,
      completedAt: new Date(this.clock()).toISOString(),
    });
  }
}

function isActive(status: AIAnalysisTaskRecord['status']): boolean {
  return ['queued', 'preparing_context', 'analyzing', 'retrying'].includes(status);
}

function taskDeadlineRemaining(createdAt: string, currentTime: number): number {
  return new Date(createdAt).getTime() + AI_ANALYSIS_TASK_DEADLINE_MS - currentTime;
}

function retryDelayMs(attempt: number): number {
  return Math.min(30_000, 1_000 * 2 ** (attempt - 1));
}

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    const timeout = setTimeout(() => resolve(true), delayMs);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timeout);
        resolve(false);
      },
      { once: true },
    );
  });
}

function anySignal(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      return controller.signal;
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

function classifyFailure(error: unknown): Failure {
  const details =
    typeof error === 'object' && error !== null
      ? (error as { statusCode?: unknown; retryAfterMs?: unknown; name?: unknown; message?: unknown })
      : {};
  const statusCode = typeof details.statusCode === 'number' ? details.statusCode : undefined;
  const message = typeof details.message === 'string' ? details.message : '';
  const rateLimitDelay = retryAfterMs(details);
  if (details.name === 'AbortError' || details.name === 'TimeoutError' || /timed? out/i.test(message))
    return {
      code: 'PROVIDER_TIMEOUT',
      message: 'Provider request timed out; retrying the analysis.',
      transient: true,
    };
  if (statusCode === 429)
    return {
      code: 'PROVIDER_RATE_LIMITED',
      message: 'Provider is rate-limiting this key; retrying the analysis.',
      transient: true,
      ...(rateLimitDelay !== undefined ? { retryAfterMs: rateLimitDelay } : {}),
    };
  if (statusCode === 408 || (statusCode !== undefined && statusCode >= 500))
    return {
      code: 'PROVIDER_TEMPORARY_FAILURE',
      message: 'Provider is temporarily unavailable; retrying the analysis.',
      transient: true,
    };
  if (
    details.name === 'AI_NoObjectGeneratedError' ||
    /no output generated|structured response|mapping proposal/i.test(message)
  )
    return {
      code: 'INVALID_PROVIDER_RESPONSE',
      message: 'Provider returned an invalid mapping proposal.',
      transient: false,
    };
  if (statusCode === 401 || statusCode === 403 || /api key|credential|unauthori[sz]ed/i.test(message))
    return {
      code: 'INVALID_PROVIDER_KEY',
      message: 'The configured provider API key is not valid.',
      transient: false,
    };
  if (/provider key is not configured/i.test(message))
    return {
      code: 'PROVIDER_KEY_MISSING',
      message: 'Provider key is not configured.',
      transient: false,
    };
  if (/privacy preview changed/i.test(message))
    return {
      code: 'PRIVACY_PREVIEW_CHANGED',
      message: 'Privacy Preview changed. Review and approve the current payload.',
      transient: false,
    };
  if (details.name === 'ProviderCapabilityError')
    return {
      code: 'MODEL_CAPABILITY_UNAVAILABLE',
      message: 'Selected provider model is unavailable. Choose a currently available model and retry.',
      transient: false,
    };
  if (statusCode !== undefined && statusCode >= 400)
    return {
      code: 'PROVIDER_REQUEST_REJECTED',
      message: 'Provider rejected the mapping request. Check the configured model and API access.',
      transient: false,
    };
  if (/fetch failed|network|socket|econn|enotfound/i.test(message))
    return {
      code: 'PROVIDER_TRANSPORT_ERROR',
      message: 'Provider connection was interrupted; retrying the analysis.',
      transient: true,
    };
  return {
    code: 'PROVIDER_REQUEST_FAILED',
    message: 'Provider request could not be completed.',
    transient: false,
  };
}

function retryAfterMs(details: {
  retryAfterMs?: unknown;
  headers?: unknown;
  responseHeaders?: unknown;
}): number | undefined {
  if (typeof details.retryAfterMs === 'number' && details.retryAfterMs >= 0)
    return details.retryAfterMs;
  const headers = details.responseHeaders ?? details.headers;
  const value =
    headers instanceof Headers
      ? headers.get('retry-after')
      : headers && typeof headers === 'object'
        ? (headers as Record<string, unknown>)['retry-after'] ??
          (headers as Record<string, unknown>)['Retry-After']
        : undefined;
  if (typeof value !== 'string') return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}
