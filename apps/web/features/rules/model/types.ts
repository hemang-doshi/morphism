export function containsSecretLikeValue(value: string): boolean {
  return [
    /\b(?:api[_-]?key|client[_-]?secret|secret|token|password)\s*[:=]\s*\S{8,}/i,
    /\bauthorization\s*:\s*bearer\s+[a-z0-9._~-]{16,}/i,
    /\bsk-[a-z0-9_-]{12,}/i,
  ].some((pattern) => pattern.test(value));
}

export function structuredRuleLabel(value: Record<string, unknown> | null): string {
  if (!value) return 'Rule interpretation pending';
  if (value.kind === 'validation') return 'Validation rule';
  if (value.kind === 'transform') return 'Transformation rule';
  return 'Structured rule';
}
