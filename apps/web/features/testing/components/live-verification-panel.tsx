import { Cable, ShieldOff } from 'lucide-react';

import styles from './testing.module.css';

export type LiveVerificationCapability = {
  connectionLabel: string;
  environments: Array<'staging' | 'production'>;
};

export function LiveVerificationPanel({
  capability,
  onPrepare,
}: {
  capability: LiveVerificationCapability | null;
  onPrepare?: (environment: 'staging' | 'production') => void;
}) {
  if (!capability) {
    return (
      <section className={styles.liveUnavailable}>
        <ShieldOff aria-hidden="true" />
        <div><h2>Live verification unavailable</h2><p>No business API connection is configured. Local file executions are not labeled as live verification.</p></div>
      </section>
    );
  }
  return (
    <section className={styles.liveAvailable}>
      <Cable aria-hidden="true" />
      <div><h2>Live verification</h2><p>{capability.connectionLabel} · {capability.environments.join(' and ')}</p></div>
      {onPrepare
        ? capability.environments.map((environment) => (
            <button
              key={environment}
              type="button"
              onClick={() => onPrepare(environment)}
            >
              {capability.environments.length === 1
                ? 'Prepare live verification'
                : `Prepare ${environment} verification`}
            </button>
          ))
        : null}
    </section>
  );
}
