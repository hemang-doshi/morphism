import { AlertTriangle, Ban, CircleCheck } from 'lucide-react';

import type { SafeTestResult } from './test-readiness-summary';
import styles from './testing.module.css';

export function TestFailureCard({ test }: { test: SafeTestResult }) {
  const Icon = test.status === 'passed' ? CircleCheck : test.blocking ? Ban : AlertTriangle;
  return (
    <article className={styles.testCard} data-status={test.status}>
      <Icon aria-hidden="true" size={16} />
      <div><strong>{test.name}</strong><p>{test.detail}</p></div>
      <span>{test.blocking ? 'Blocking' : test.status === 'warning' ? 'Warning' : 'Passed'}</span>
    </article>
  );
}
