import { Bot, Code2, GitBranch, HardDrive } from 'lucide-react';

import styles from '../marketing.module.css';

const signals = [
  { icon: HardDrive, label: 'Local-first data boundary' },
  { icon: Bot, label: 'Bring your own provider' },
  { icon: GitBranch, label: 'Open-source' },
  { icon: Code2, label: 'TypeScript-first output' },
] as const;

export function TrustRow() {
  return (
    <section className={styles.trustRow} aria-label="Morphism trust principles">
      {signals.map((signal) => {
        const Icon = signal.icon;
        return <span key={signal.label}><Icon aria-hidden="true" size={16} />{signal.label}</span>;
      })}
    </section>
  );
}
