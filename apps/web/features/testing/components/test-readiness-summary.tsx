import { AlertTriangle, CheckCircle2, Clock3, XCircle } from 'lucide-react';

import { TestGroup } from './test-group';
import styles from './testing.module.css';

export type SafeTestResult = {
  id: string;
  name: string;
  group: string;
  status: 'passed' | 'failed' | 'warning';
  blocking: boolean;
  detail: string;
};

export function TestReadinessSummary({ tests, stale }: { tests: SafeTestResult[]; stale: boolean }) {
  const blocking = tests.filter((test) => test.blocking && test.status !== 'passed').length;
  const warnings = tests.filter((test) => test.status === 'warning').length;
  const passed = tests.filter((test) => test.status === 'passed').length;
  const groups = Object.entries(
    tests.reduce<Record<string, SafeTestResult[]>>((result, test) => {
      (result[test.group] ??= []).push(test);
      return result;
    }, {}),
  );
  const Icon = stale ? Clock3 : blocking ? XCircle : CheckCircle2;
  return (
    <section className={styles.readiness}>
      <header data-state={stale ? 'stale' : blocking ? 'blocked' : 'ready'}>
        <Icon aria-hidden="true" />
        <div><p>Automatic safe tests</p><h2>{stale ? 'Tests need to run again' : blocking ? `${blocking} blocking ${blocking === 1 ? 'failure' : 'failures'}` : 'Local verification passed'}</h2><span>{stale ? 'A consequential draft change invalidated the previous checksum.' : `${passed} passed · ${warnings} warnings · no external requests`}</span></div>
        {warnings ? <small><AlertTriangle aria-hidden="true" size={13} />{warnings} warning{warnings === 1 ? '' : 's'}</small> : null}
      </header>
      <div className={styles.groups}>{groups.map(([group, items]) => <TestGroup key={group} name={group} tests={items} />)}</div>
    </section>
  );
}
