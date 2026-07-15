import { CheckCircle2, CircleAlert, LoaderCircle, PauseCircle, RotateCcw, XCircle } from 'lucide-react';

import { CompilerVisualization } from './compiler-visualization';
import styles from './build.module.css';

export type BuildTask = {
  id: string;
  status: 'queued' | 'preparing_context' | 'analyzing' | 'retrying' | 'completed' | 'failed' | 'cancelled';
  stage: string;
  attemptCount: number;
  retryAt: string | null;
  failure: { code: string; message: string } | null;
  result: {
    proposals: Array<Record<string, unknown>>;
    clarifications: Array<Record<string, unknown>>;
    provenance: Record<string, unknown>;
    usage: { inputTokens: number; outputTokens: number };
    application?: {
      draftChecksum: string;
      proposalCount: number;
      clarificationCount: number;
      verificationRunId: string;
    };
  } | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

const presentation: Record<BuildTask['status'], { label: string; detail: string; icon: typeof LoaderCircle }> = {
  queued: { label: 'Queued securely', detail: 'The persisted build is waiting for a local worker.', icon: PauseCircle },
  preparing_context: { label: 'Preparing minimized context', detail: 'Morphism is applying your Privacy Preview and excluding sensitive values.', icon: LoaderCircle },
  analyzing: { label: 'Comparing contract meaning', detail: 'Routine deterministic mappings are separated from consequential assumptions.', icon: LoaderCircle },
  retrying: { label: 'Retrying provider request', detail: 'The same approved fingerprint is being retried within bounded limits.', icon: RotateCcw },
  completed: { label: 'First draft built', detail: 'The result is persisted. Review only the decisions that can change behavior.', icon: CheckCircle2 },
  failed: { label: 'Build needs attention', detail: 'Your contracts and description are preserved. Retry when the provider is available.', icon: CircleAlert },
  cancelled: { label: 'Build cancelled', detail: 'No additional provider request will be started for this task.', icon: XCircle },
};

export function BuildProgress({
  task,
  onCancel,
  cancelPending = false,
}: {
  task: BuildTask;
  onCancel?: () => void;
  cancelPending?: boolean;
}) {
  const state = presentation[task.status];
  const Icon = state.icon;
  const active = ['queued', 'preparing_context', 'analyzing', 'retrying'].includes(task.status);
  return (
    <section className={styles.progress} aria-live="polite" aria-atomic="true">
      <CompilerVisualization complete={task.status === 'completed'} />
      <div className={styles.progressState} data-status={task.status}>
        <Icon aria-hidden="true" className={active ? styles.spinning : undefined} />
        <div><p>{task.stage.replaceAll('_', ' ')}</p><h2>{state.label}</h2><span>{state.detail}</span></div>
        <small>Attempt {Math.max(task.attemptCount, 1)} of 3</small>
      </div>
      {task.failure ? <p className={styles.failure} role="alert">{task.failure.message}</p> : null}
      {active && onCancel ? (
        <button
          className={styles.cancel}
          type="button"
          disabled={cancelPending}
          onClick={onCancel}
        >
          {cancelPending ? 'Cancelling build…' : 'Cancel build'}
        </button>
      ) : null}
    </section>
  );
}
