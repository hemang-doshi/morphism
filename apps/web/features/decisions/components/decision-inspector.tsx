import { ArrowRight, BookOpenCheck, ExternalLink, FileCode2, FlaskConical, GitBranch, ShieldAlert } from 'lucide-react';
import { forwardRef } from 'react';
import type { IntegrationDecision } from '@morphism/domain';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { categoryLabel, presentEvidenceValue } from '../model/presentation';
import styles from './decisions.module.css';

const artifactIcon = {
  mapping: GitBranch,
  test: FlaskConical,
  rule: BookOpenCheck,
  code: FileCode2,
};

export const DecisionInspector = forwardRef<
  HTMLHeadingElement,
  {
    decision: IntegrationDecision;
    position: number;
    total: number;
    promoteToRule: boolean;
    disabled: boolean;
    onPromoteToRuleChange: (value: boolean) => void;
    onResolve: (optionId: string) => void;
    onEvidence: () => void;
    onCanvas: () => void;
  }
>(function DecisionInspector(
  {
    decision,
    position,
    total,
    promoteToRule,
    disabled,
    onPromoteToRuleChange,
    onResolve,
    onEvidence,
    onCanvas,
  },
  headingRef,
) {
  const recommendation = decision.recommendation;
  const alternativeOptions = decision.options.filter(
    (option) => option.id !== recommendation?.id,
  );

  return (
    <article className={styles.inspector} aria-labelledby={`decision-${decision.id}-heading`}>
      <header className={styles.inspectorHeader}>
        <div>
          <p className={styles.eyebrow}>Decision {position} of {total}</p>
          <h2 id={`decision-${decision.id}-heading`} ref={headingRef} tabIndex={-1}>
            {decision.question}
          </h2>
        </div>
        <div className={styles.inspectorBadges}>
          <Badge variant={decision.severity === 'blocking' ? 'destructive' : 'warning'}>
            {decision.severity === 'blocking' ? <ShieldAlert aria-hidden="true" /> : null}
            {decision.severity === 'blocking' ? 'Blocking' : 'Warning'}
          </Badge>
          <Badge variant="outline">{categoryLabel[decision.category]}</Badge>
        </div>
      </header>

      <div className={styles.referenceGrid}>
        <section>
          <span>Source context</span>
          {decision.sourceRefs.length > 0 ? (
            <ul>{decision.sourceRefs.map((item) => <li key={item.path}><code>{item.path}</code></li>)}</ul>
          ) : <p>No source field is isolated.</p>}
        </section>
        <ArrowRight aria-hidden="true" />
        <section>
          <span>Destination context</span>
          {decision.destinationRefs.length > 0 ? (
            <ul>{decision.destinationRefs.map((item) => <li key={item.path}><code>{item.path}</code></li>)}</ul>
          ) : <p>No destination field is isolated.</p>}
        </section>
      </div>

      {recommendation ? (
        <section className={styles.recommendation} aria-labelledby="recommendation-heading">
          <p className={styles.eyebrow}>Morphism recommends</p>
          <h3 id="recommendation-heading">{recommendation.label}</h3>
          <p>{recommendation.description}</p>
          <div>
            <strong>Why this is recommended</strong>
            <ul>
              {decision.evidence.slice(0, 3).map((item, index) => (
                <li key={`${item.label}:${index}`}>
                  <span>{item.label}</span>
                  {presentEvidenceValue(item.label, item.value)}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : (
        <section className={styles.noRecommendation}>
          <strong>Morphism could not determine a safe recommendation.</strong>
          <p>Review the evidence and choose the behavior that matches the destination contract.</p>
        </section>
      )}

      <section className={styles.consequences} aria-labelledby="consequences-heading">
        <h3 id="consequences-heading">Consequences</h3>
        <ul>
          {decision.consequences.map((consequence, index) => (
            <li key={`${consequence.optionId}:${index}`}>
              <strong>
                {decision.options.find((option) => option.id === consequence.optionId)?.label ??
                  consequence.optionId}
              </strong>
              <span>{consequence.description}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.artifacts} aria-labelledby="artifacts-heading">
        <h3 id="artifacts-heading">Affected artifacts</h3>
        <ul>
          {decision.affectedArtifacts.map((artifact) => {
            const Icon = artifactIcon[artifact.kind];
            return (
              <li key={`${artifact.kind}:${artifact.id}`}>
                <Icon aria-hidden="true" />
                <span>{artifact.kind}</span>
                <code>{artifact.id}</code>
              </li>
            );
          })}
        </ul>
      </section>

      {decision.canPromoteToRule ? (
        <label className={styles.ruleChoice}>
          <input
            checked={promoteToRule}
            onChange={(event) => onPromoteToRuleChange(event.currentTarget.checked)}
            type="checkbox"
          />
          <span>
            <strong>Save this answer as a permanent rule</strong>
            <small>Apply the confirmed behavior to future drafts with provenance.</small>
          </span>
        </label>
      ) : null}

      <div className={styles.primaryActions}>
        {recommendation ? (
          <Button disabled={disabled} onClick={() => onResolve(recommendation.id)} size="lg">
            Accept recommendation
          </Button>
        ) : null}
        {alternativeOptions.map((option) => (
          <Button
            disabled={disabled}
            key={option.id}
            onClick={() => onResolve(option.id)}
            variant="outline"
          >
            {option.label}
          </Button>
        ))}
      </div>
      <div className={styles.secondaryActions}>
        <Button onClick={onEvidence} variant="ghost">
          Explain evidence
        </Button>
        <Button onClick={onCanvas} variant="ghost">
          Open in canvas <ExternalLink aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
});
