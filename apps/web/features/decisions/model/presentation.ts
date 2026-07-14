import type { IntegrationDecision } from '@morphism/domain';

export type DecisionFilter = 'all' | IntegrationDecision['category'];

export const decisionFilters: ReadonlyArray<{ value: DecisionFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'business_ambiguity', label: 'Business ambiguity' },
  { value: 'missing_context', label: 'Missing context' },
  { value: 'semantic_conflict', label: 'Semantic conflict' },
  { value: 'risk', label: 'Risk' },
  { value: 'required_field', label: 'Required field' },
  { value: 'validation_conflict', label: 'Validation conflict' },
];

export const categoryLabel: Record<IntegrationDecision['category'], string> = {
  business_ambiguity: 'Business ambiguity',
  missing_context: 'Missing context',
  semantic_conflict: 'Semantic conflict',
  required_field: 'Required field',
  risk: 'Risk',
  validation_conflict: 'Validation conflict',
};

export function filterDecisions(
  decisions: IntegrationDecision[],
  filter: DecisionFilter,
  query: string,
) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return decisions.filter((decision) => {
    if (filter !== 'all' && decision.category !== filter) return false;
    if (!normalizedQuery) return true;
    return [
      decision.title,
      decision.question,
      ...decision.sourceRefs.flatMap((reference) => [reference.label, reference.path]),
      ...decision.destinationRefs.flatMap((reference) => [reference.label, reference.path]),
    ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
  });
}

const secretLabel = /(?:api[ _-]?key|authorization|password|secret|token|credential)/i;
const secretValue = /(?:bearer\s+[a-z0-9._~+/-]{8,}|(?:api[ _-]?key|token|secret)\s*[:=]\s*\S+|\bsk-[a-z0-9_-]{8,})/i;

export function presentEvidenceValue(label: string, value: string) {
  return secretLabel.test(label) || secretValue.test(value) ? 'Sensitive value removed' : value;
}

export function nextOpenDecision(
  decisions: IntegrationDecision[],
  currentId: string,
  direction: 1 | -1,
) {
  const open = decisions.filter((decision) => decision.status === 'open');
  if (open.length === 0) return undefined;
  const currentIndex = open.findIndex((decision) => decision.id === currentId);
  if (currentIndex < 0) return direction === 1 ? open[0] : open[open.length - 1];
  return open[(currentIndex + direction + open.length) % open.length];
}

export function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}
