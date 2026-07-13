import { HardDrive } from 'lucide-react';

export function LocalTrustIndicator({ compact = false }: { compact?: boolean }) {
  return (
    <div className="local-trust" data-compact={compact ? 'true' : 'false'}>
      <span className="local-trust__icon" aria-hidden="true">
        <HardDrive />
        <i />
      </span>
      <span className="local-trust__copy">
        <strong>Local workspace</strong>
        <small>Data leaves only with approval</small>
      </span>
    </div>
  );
}
