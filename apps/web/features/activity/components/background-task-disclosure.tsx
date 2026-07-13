import type { BuildTask } from '@/features/onboarding/components/build-progress';

import styles from './background-task-disclosure.module.css';

export function BackgroundTaskDisclosure({ task }: { task: BuildTask }) {
  return (
    <details className={styles.disclosure}>
      <summary>Technical task details</summary>
      <dl>
        <div><dt>Task</dt><dd><code>{task.id}</code></dd></div>
        <div><dt>Persisted stage</dt><dd>{task.stage}</dd></div>
        <div><dt>Status</dt><dd>{task.status}</dd></div>
        <div><dt>Last update</dt><dd>{new Date(task.updatedAt).toLocaleString()}</dd></div>
      </dl>
      <p>Provider prompts, raw responses, secrets, and hidden reasoning are not displayed here.</p>
    </details>
  );
}
