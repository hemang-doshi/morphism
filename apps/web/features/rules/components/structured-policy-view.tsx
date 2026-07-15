import type { IntegrationRule } from '@morphism/domain';
import { Braces, CircleAlert, CheckCircle2 } from 'lucide-react';

import { structuredRuleLabel } from '../model/types';
import styles from './rules.module.css';

function entries(structured: Record<string, unknown> | null) {
  if (!structured) return [];
  return Object.entries(structured).filter(([key]) => key !== 'kind');
}

export function StructuredPolicyView({ rule }: { rule: IntegrationRule }) {
  const ambiguous = rule.status === 'needs_confirmation';
  return (
    <article className={styles.ruleCard} data-status={rule.status}>
      <header>
        <span>{ambiguous ? <CircleAlert aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}</span>
        <div><p>{structuredRuleLabel(rule.structured)}</p><strong>{rule.text}</strong></div>
        <small>Revision {rule.revision}</small>
      </header>
      {rule.structured ? (
        <dl>
          {entries(rule.structured).map(([key, value]) => (
            <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{value === null ? 'Needs confirmation' : String(value)}</dd></div>
          ))}
        </dl>
      ) : <p>Closed rule structure is pending.</p>}
      <footer><Braces aria-hidden="true" size={14} /> Compiles only to Morphism’s supported transform and validation schema.</footer>
    </article>
  );
}
