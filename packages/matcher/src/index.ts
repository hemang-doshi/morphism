import type { TransformNode } from '@morphism/contract';
import type { TargetField } from '@morphism/schema';

export type MatchSourceField = {
  name: string;
  inferredType: string;
  candidateEnum: boolean;
  candidateIdentifier: boolean;
  commonValues: Array<{ value: unknown; count: number }>;
  patterns: string[];
  sensitiveKinds?: string[];
  description?: string;
  neverShareable?: boolean;
};

export type MappingMemory = {
  targetPath: string;
  sourceNames: string[];
  transform: TransformNode;
  aliases: string[];
  approvals: number;
};

export type HeuristicSuggestion = {
  id: string;
  target: string;
  sources: string[];
  transform: TransformNode;
  mappingType: 'direct' | 'transformed' | 'composite';
  deterministicScore: number;
  combinedConfidence: number;
  confidenceState: 'safe' | 'review' | 'clarification' | 'invalid' | 'unmapped';
  evidence: string[];
  assumptions: string[];
  risks: string[];
  requiresApproval: true;
  reversible: 'full' | 'partial' | 'none';
  lossy: boolean;
  /**
   * A matcher-owned verdict. Callers may auto-apply this suggestion only when
   * no provider proposal or clarification contributes to the same target.
   */
  autoApprovable: boolean;
};

const abbreviations: Record<string, string[]> = {
  sku: ['stock', 'keeping', 'unit'],
  mrp: ['maximum', 'retail', 'price'],
  msrp: ['list', 'price'],
  qty: ['quantity'],
  amt: ['amount'],
  desc: ['description'],
  avail: ['availability'],
  img: ['image'],
  url: ['url'],
  id: ['identifier'],
};

const semanticPairs: Array<[RegExp, RegExp, number, string]> = [
  [/item.*code|sku/i, /sku|stock.*keeping/i, 0.99, 'SKU semantics'],
  [/product.*name|item.*name/i, /title|name/i, 0.94, 'product-title semantics'],
  [/mrp|maximum.*retail/i, /list.*price|price.*list/i, 0.96, 'MRP-to-list-price semantics'],
  [/selling.*price/i, /sale.*price/i, 0.97, 'sale-price semantics'],
  [/stock.*status/i, /availability|inventory.*status/i, 0.94, 'stock availability semantics'],
  [/available.*on/i, /start.*date|available.*date/i, 0.91, 'availability-date semantics'],
  [/weight$/i, /weight.*gram/i, 0.88, 'weight semantics'],
  [/weight.*unit/i, /weight.*unit/i, 0.98, 'unit semantics'],
  [/image.*url/i, /image.*url/i, 0.99, 'image URL semantics'],
  [/country.*origin/i, /country.*origin/i, 0.99, 'country-of-origin semantics'],
];

const round = (value: number) =>
  Math.round(Math.max(0, Math.min(1, value)) * 1000) / 1000;

function words(value: string): string[] {
  const raw = value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return raw.flatMap((word) => [word, ...(abbreviations[word] ?? [])]);
}

function nameSimilarity(source: string, target: string): { score: number; reason: string } {
  const sourceWords = new Set(words(source));
  const targetWords = new Set(words(target));
  const compact = (value: string) => words(value).join('');
  if (compact(source) === compact(target)) return { score: 1, reason: 'normalized names match' };
  for (const [left, right, score, reason] of semanticPairs) {
    if (left.test(source) && right.test(target)) return { score, reason };
  }
  const intersection = [...sourceWords].filter((word) => targetWords.has(word)).length;
  const union = new Set([...sourceWords, ...targetWords]).size;
  return {
    score: union ? intersection / union : 0,
    reason: intersection ? 'shared name tokens' : 'no name evidence',
  };
}

function compatible(source: string, target: TargetField['type']): number {
  if (source === target) return 1;
  if (target === 'timestamp' && source === 'date') return 0.88;
  if (target === 'date' && source === 'string') return 0.78;
  if (
    (target === 'decimal' || target === 'integer') &&
    (source === 'decimal' || source === 'integer')
  )
    return 0.9;
  if ((target === 'decimal' || target === 'integer') && source === 'string') return 0.65;
  if (target === 'enum' && source === 'string') return 0.82;
  if (target === 'string') return 0.72;
  return 0.15;
}

function defaultTransform(
  source: MatchSourceField,
  target: TargetField,
): {
  node: TransformNode;
  type: 'direct' | 'transformed';
  reversible: 'full' | 'partial' | 'none';
  lossy: boolean;
  risk?: string;
} {
  const input: TransformNode = { op: 'field', name: source.name };
  if (target.type === 'date')
    return {
      node: { op: 'parse_date', input, formats: ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'] },
      type: 'transformed',
      reversible: 'partial',
      lossy: false,
      risk: 'Date format must be confirmed',
    };
  if (target.type === 'timestamp')
    return {
      node: { op: 'parse_date', input, formats: ['YYYY-MM-DDTHH:mm:ssZ', 'YYYY-MM-DD'] },
      type: 'transformed',
      reversible: 'partial',
      lossy: false,
      risk: 'Timezone semantics must be confirmed',
    };
  if (/minor/i.test(target.path) && /price|mrp|amount/i.test(source.name))
    return {
      node: { op: 'currency_to_minor', input, currency: 'INR', rounding: 'half_up' },
      type: 'transformed',
      reversible: 'partial',
      lossy: true,
      risk: 'Assumes INR major units',
    };
  if (
    (target.type === 'integer' || target.type === 'decimal') &&
    source.inferredType === 'string'
  )
    return {
      node: { op: 'parse_decimal', input },
      type: 'transformed',
      reversible: 'partial',
      lossy: false,
      risk: 'Locale separators must be confirmed',
    };
  return {
    node: { op: 'identity', input },
    type: 'direct',
    reversible: 'full',
    lossy: false,
  };
}

export function suggestMappings(
  sourceFields: MatchSourceField[],
  targetFields: TargetField[],
  memory: MappingMemory[] = [],
): HeuristicSuggestion[] {
  const suggestions = targetFields
    .filter((target) => target.type !== 'object')
    .map((target): HeuristicSuggestion => {
      const prior = memory.find(
        (item) =>
          item.targetPath === target.path &&
          item.sourceNames.every((name) => sourceFields.some((field) => field.name === name)),
      );
      if (prior)
        return {
          id: `sug_${slug(target.path)}`,
          target: target.path,
          sources: prior.sourceNames,
          transform: prior.transform,
          mappingType: prior.sourceNames.length > 1 ? 'composite' : 'transformed',
          deterministicScore: 0.995,
          combinedConfidence: 0.995,
          confidenceState: 'safe',
          evidence: [
            `Approved mapping memory (${prior.approvals} approval${prior.approvals === 1 ? '' : 's'})`,
          ],
          assumptions: [],
          risks: [],
          requiresApproval: true,
          reversible: 'partial',
          lossy: false,
          autoApprovable: false,
        };

      const aliasMemory = memory.find(
        (item) =>
          item.targetPath === target.path &&
          item.sourceNames.length === 1 &&
          item.aliases.some((alias) => sourceFields.some((field) => field.name === alias)),
      );
      if (aliasMemory) {
        const alias = aliasMemory.aliases.find((candidate) =>
          sourceFields.some((field) => field.name === candidate),
        )!;
        return {
          id: `sug_${slug(target.path)}`,
          target: target.path,
          sources: [alias],
          transform: replaceField(aliasMemory.transform, aliasMemory.sourceNames[0]!, alias),
          mappingType: 'transformed',
          deterministicScore: 0.98,
          combinedConfidence: 0.98,
          confidenceState: 'safe',
          evidence: [`Approved mapping alias “${alias}”`],
          assumptions: [],
          risks: [],
          requiresApproval: true,
          reversible: 'partial',
          lossy: false,
          autoApprovable: false,
        };
      }

      const candidates = sourceFields
        .map((source) => {
          const name = nameSimilarity(source.name, target.path);
          const type = compatible(source.inferredType, target.type);
          const pattern =
            (source.candidateIdentifier && /sku|id|code/i.test(target.path)) ||
            (source.candidateEnum && target.type === 'enum')
              ? 1
              : 0.4;
          const domain =
            target.enum?.length &&
            source.commonValues.some(({ value }) => target.enum?.includes(value as never))
              ? 1
              : 0.35;
          const weighted = round(
            name.score * 0.65 + type * 0.2 + pattern * 0.1 + domain * 0.05,
          );
          return {
            source,
            name,
            type,
            pattern,
            domain,
            score: name.score === 1 && type >= 0.9 ? Math.max(0.97, weighted) : weighted,
          };
        })
        .sort((left, right) =>
          right.score - left.score || left.source.name.localeCompare(right.source.name, 'en'),
        );

      const best = candidates[0];
      if (!best || best.score < 0.35)
        return {
          id: `sug_${slug(target.path)}`,
          target: target.path,
          sources: [],
          transform: { op: 'literal', value: null },
          mappingType: 'direct',
          deterministicScore: best?.score ?? 0,
          combinedConfidence: best?.score ?? 0,
          confidenceState: 'unmapped',
          evidence: ['No credible deterministic candidate'],
          assumptions: [],
          risks: ['Manual mapping required'],
          requiresApproval: true,
          reversible: 'none',
          lossy: false,
          autoApprovable: false,
        };

      const second = candidates[1];
      const ambiguous = Boolean(second && best.score - second.score < 0.08 && second.score >= 0.6);
      const invalid = best.type < 0.25;
      const transform = defaultTransform(best.source, target);
      const state = invalid
        ? 'invalid'
        : ambiguous || best.score < 0.7
          ? 'clarification'
          : best.score >= 0.95
            ? 'safe'
            : 'review';
      const risks = [
        ...(ambiguous && second
          ? [`Ambiguous with ${second.source.name} (${second.score})`]
          : []),
        ...(invalid ? [`Type conflict: ${best.source.inferredType} → ${target.type}`] : []),
        ...(transform.risk ? [transform.risk] : []),
      ];
      const assumptions = transform.risk ? [transform.risk] : [];
      const autoApprovable =
        state === 'safe' &&
        !ambiguous &&
        best.type === 1 &&
        transform.type === 'direct' &&
        transform.node.op === 'identity' &&
        transform.reversible === 'full' &&
        !transform.lossy &&
        assumptions.length === 0 &&
        risks.length === 0 &&
        !best.source.neverShareable &&
        (best.source.sensitiveKinds?.length ?? 0) === 0;

      return {
        id: `sug_${slug(target.path)}`,
        target: target.path,
        sources: [best.source.name],
        transform: transform.node,
        mappingType: transform.type,
        deterministicScore: best.score,
        combinedConfidence: best.score,
        confidenceState: state,
        evidence: [
          best.name.reason,
          `type compatibility ${round(best.type)}`,
          `pattern compatibility ${round(best.pattern)}`,
        ],
        assumptions,
        risks,
        requiresApproval: true,
        reversible: transform.reversible,
        lossy: transform.lossy,
        autoApprovable,
      };
    });

  // One source cannot be silently auto-applied to more than one destination.
  const autoSourceUse = new Map<string, number>();
  for (const suggestion of suggestions) {
    if (!suggestion.autoApprovable) continue;
    const source = suggestion.sources[0]!;
    autoSourceUse.set(source, (autoSourceUse.get(source) ?? 0) + 1);
  }
  return suggestions.map((suggestion) =>
    suggestion.autoApprovable && autoSourceUse.get(suggestion.sources[0]!) !== 1
      ? { ...suggestion, autoApprovable: false }
      : suggestion,
  );
}

const slug = (value: string) =>
  value
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase();

function replaceField(node: TransformNode, from: string, to: string): TransformNode {
  if (node.op === 'field') return node.name === from ? { op: 'field', name: to } : node;
  const next = structuredClone(node) as Record<string, unknown>;
  for (const [key, value] of Object.entries(next)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && 'op' in value)
      next[key] = replaceField(value as TransformNode, from, to);
    else if (Array.isArray(value))
      next[key] = value.map((item) =>
        item && typeof item === 'object' && 'op' in item
          ? replaceField(item as TransformNode, from, to)
          : item,
      );
    else if (key === 'fields' && value && typeof value === 'object')
      next[key] = Object.fromEntries(
        Object.entries(value as Record<string, TransformNode>).map(([name, child]) => [
          name,
          replaceField(child, from, to),
        ]),
      );
  }
  return next as TransformNode;
}
