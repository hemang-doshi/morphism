import { Braces, Database, FileJson2, FileUp, Globe2, PenLine } from 'lucide-react';

import {
  contractAcquisitionCapabilities,
  type ContractMethodId,
  type ContractSide,
} from '../model/capabilities';
import styles from './contract-import.module.css';

const icons: Partial<Record<ContractMethodId, typeof FileUp>> = {
  file_upload: FileUp,
  representative_json: Braces,
  json_schema: FileJson2,
  visual_builder: PenLine,
  database_schema: Database,
  live_api: Globe2,
};

export function ContractMethodPicker({
  side,
  selected,
  onSelect,
}: {
  side: ContractSide;
  selected: ContractMethodId;
  onSelect: (method: ContractMethodId) => void;
}) {
  const relevant = contractAcquisitionCapabilities.filter(
    (item) => item.side === side || item.side === 'both',
  );
  return (
    <div className={styles.methodRegion}>
      <div className={styles.methodGrid} aria-label={`${side} contract methods`}>
        {relevant.filter((item) => item.available).map((item) => {
          const Icon = icons[item.id] ?? FileJson2;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected === item.id}
              onClick={() => onSelect(item.id)}
            >
              <span><Icon aria-hidden="true" size={18} /></span>
              <strong>{item.label}</strong>
              <small>{item.description}</small>
            </button>
          );
        })}
      </div>
      <details className={styles.futureMethods}>
        <summary>Other contract types</summary>
        <div>
          {relevant.filter((item) => !item.available).map((item) => (
            <article key={item.id}>
              <strong>{item.label}</strong>
              <span>{item.description}</span>
              <small>{item.recovery}</small>
            </article>
          ))}
        </div>
      </details>
    </div>
  );
}
