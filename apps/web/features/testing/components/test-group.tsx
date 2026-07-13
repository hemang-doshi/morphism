import type { SafeTestResult } from './test-readiness-summary';
import { TestFailureCard } from './test-failure-card';
import styles from './testing.module.css';

export function TestGroup({ name, tests }: { name: string; tests: SafeTestResult[] }) {
  const needsAttention = tests.some((test) => test.status !== 'passed');
  const passed = tests.filter((test) => test.status === 'passed').length;
  return (
    <details className={styles.group} open={needsAttention}>
      <summary><span><strong>{name}</strong><small>{passed}/{tests.length} passed</small></span><i>{needsAttention ? 'Needs attention' : 'Passed'}</i></summary>
      <div>{tests.map((test) => <TestFailureCard key={test.id} test={test} />)}</div>
    </details>
  );
}
