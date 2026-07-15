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

const fieldMappingOperations = [
  { value: 'identity', label: 'Identity / rename' },
  { value: 'trim', label: 'Trim whitespace' },
  { value: 'uppercase', label: 'Uppercase' },
  { value: 'lowercase', label: 'Lowercase' },
  { value: 'title_case', label: 'Title case' },
  { value: 'cast_string', label: 'Cast to string' },
  { value: 'cast_integer', label: 'Cast to integer' },
  { value: 'cast_decimal', label: 'Cast to decimal' },
  { value: 'cast_boolean', label: 'Cast to boolean' },
] as const;

type FieldMappingOperation = (typeof fieldMappingOperations)[number]['value'];
type FieldMappingAnswer = {
  kind: 'field_mapping';
  source: string;
  operation: FieldMappingOperation;
};

function fieldMappingAnswer(value: unknown): FieldMappingAnswer | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const candidate = value as Partial<FieldMappingAnswer>;
  if (
    candidate.kind !== 'field_mapping' ||
    typeof candidate.source !== 'string' ||
    !fieldMappingOperations.some((operation) => operation.value === candidate.operation)
  )
    return undefined;
  return candidate as FieldMappingAnswer;
}

export const DecisionInspector = forwardRef<
  HTMLHeadingElement,
  {
    decision: IntegrationDecision;
    position: number;
    total: number;
    promoteToRule: boolean;
    answer: unknown;
    disabled: boolean;
    onAnswerChange: (value: unknown) => void;
    onPromoteToRuleChange: (value: boolean) => void;
    onResolve: (optionId: string, answer?: unknown) => void;
    onEvidence: () => void;
    onCanvas: () => void;
  }
>(function DecisionInspector(
  {
    decision,
    position,
    total,
    promoteToRule,
    answer,
    disabled,
    onAnswerChange,
    onPromoteToRuleChange,
    onResolve,
    onEvidence,
    onCanvas,
  },
  headingRef,
) {
  const recommendation = decision.recommendation;
  const mappingOption = decision.options.find(
    (option) => option.id === 'map_source' || option.id === 'correct',
  );
  const alternativeOptions = decision.options.filter(
    (option) => option.id !== recommendation?.id && option.id !== mappingOption?.id,
  );
  const answerSchema = decision.answerSchema;
  const answerComplete = answerSchema
    ? answerSchema.type === 'string'
      ? typeof answer === 'string' && answer.trim().length > 0
      : answerSchema.type === 'number'
        ? typeof answer === 'number' && Number.isFinite(answer)
        : typeof answer === 'boolean'
    : false;

  const answerControl = answerSchema ? (
    <section className={styles.answerEditor} aria-labelledby={`answer-${decision.id}-heading`}>
      <div>
        <h3 id={`answer-${decision.id}-heading`}>Your context</h3>
        <p>Saved to the active draft with your audit identity. Published versions remain unchanged.</p>
      </div>
      {answerSchema.enum?.length ? (
        <label>
          Answer
          <select
            aria-label="Clarification answer"
            disabled={disabled}
            onChange={(event) =>
              onAnswerChange(event.currentTarget.value ? JSON.parse(event.currentTarget.value) : undefined)
            }
            value={answer === undefined ? '' : JSON.stringify(answer)}
          >
            <option value="">Choose an answer</option>
            {answerSchema.enum.map((value, index) => (
              <option key={`${JSON.stringify(value)}:${index}`} value={JSON.stringify(value)}>
                {String(value)}
              </option>
            ))}
          </select>
        </label>
      ) : answerSchema.type === 'boolean' ? (
        <label>
          Answer
          <select
            aria-label="Clarification answer"
            disabled={disabled}
            onChange={(event) =>
              onAnswerChange(
                event.currentTarget.value === ''
                  ? undefined
                  : event.currentTarget.value === 'true',
              )
            }
            value={typeof answer === 'boolean' ? String(answer) : ''}
          >
            <option value="">Choose yes or no</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </label>
      ) : answerSchema.type === 'number' ? (
        <label>
          Answer
          <input
            aria-label="Clarification answer"
            disabled={disabled}
            onChange={(event) =>
              onAnswerChange(
                event.currentTarget.value === '' ? undefined : Number(event.currentTarget.value),
              )
            }
            type="number"
            value={typeof answer === 'number' ? answer : ''}
          />
        </label>
      ) : (
        <label>
          Answer
          <textarea
            aria-label="Clarification answer"
            disabled={disabled}
            onChange={(event) => onAnswerChange(event.currentTarget.value)}
            rows={3}
            value={typeof answer === 'string' ? answer : ''}
          />
        </label>
      )}
    </section>
  ) : null;
  const currentMapping = fieldMappingAnswer(answer);
  const mappingComplete = Boolean(
    currentMapping && decision.sourceRefs.some((source) => source.path === currentMapping.source),
  );
  const mappingControl = mappingOption ? (
    <section
      className={styles.mappingEditor}
      aria-labelledby={`mapping-${decision.id}-heading`}
    >
      <div>
        <h3 id={`mapping-${decision.id}-heading`}>Define the mapping</h3>
        <p>
          Source and transform are validated against the active source and destination contracts
          before the draft changes.
        </p>
      </div>
      {decision.sourceRefs.length > 0 ? (
        <div className={styles.mappingFields}>
          <label>
            Source field
            <select
              aria-label="Source field"
              disabled={disabled}
              onChange={(event) => {
                const source = event.currentTarget.value;
                onAnswerChange(
                  source
                    ? {
                        kind: 'field_mapping',
                        source,
                        operation: currentMapping?.operation ?? 'identity',
                      }
                    : undefined,
                );
              }}
              value={currentMapping?.source ?? ''}
            >
              <option value="">Choose a profiled source field</option>
              {decision.sourceRefs.map((source) => (
                <option key={source.path} value={source.path}>{source.label}</option>
              ))}
            </select>
          </label>
          <label>
            Transformation
            <select
              aria-label="Transformation"
              disabled={disabled || !currentMapping}
              onChange={(event) => {
                if (!currentMapping) return;
                onAnswerChange({
                  ...currentMapping,
                  operation: event.currentTarget.value as FieldMappingOperation,
                });
              }}
              value={currentMapping?.operation ?? 'identity'}
            >
              {fieldMappingOperations.map((operation) => (
                <option key={operation.value} value={operation.value}>{operation.label}</option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <p className={styles.mappingUnavailable}>
          No profiled source fields are available. Return to the source contract and finish
          profiling before resolving this decision.
        </p>
      )}
      <div className={styles.mappingFooter}>
        <p>Multi-field or conditional behavior can be added as a closed rule in Context &amp; Rules.</p>
        <Button
          disabled={disabled || !mappingComplete}
          onClick={() => onResolve(mappingOption.id, currentMapping)}
        >
          {mappingOption.label}
        </Button>
      </div>
    </section>
  ) : null;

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

      {answerControl}
      {mappingControl}

      <div className={styles.primaryActions}>
        {recommendation ? (
          <Button
            disabled={disabled || (recommendation.id === 'answer' && !answerComplete)}
            onClick={() => onResolve(recommendation.id, recommendation.id === 'answer' ? answer : undefined)}
            size="lg"
          >
            Accept recommendation
          </Button>
        ) : null}
        {alternativeOptions.map((option) => (
          <Button
            disabled={disabled || (option.id === 'answer' && !answerComplete)}
            key={option.id}
            onClick={() => onResolve(option.id, option.id === 'answer' ? answer : undefined)}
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
