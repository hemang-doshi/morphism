import { parseDocument, stringify } from 'yaml';
import { z } from 'zod';

import { contractSchema } from './schema.js';
import type { Contract } from './types.js';

export function parseContract(value: unknown): Contract {
  return contractSchema.parse(value) as Contract;
}

export function parseContractJson(input: string): Contract {
  return parseContract(JSON.parse(input) as unknown);
}

export function parseContractYaml(input: string): Contract {
  const document = parseDocument(input, { uniqueKeys: true, strict: true });
  if (document.errors.length > 0) throw document.errors[0];
  return parseContract(document.toJS({ maxAliasCount: 0 }) as unknown);
}

export function contractToJson(contract: Contract): string {
  return `${JSON.stringify(parseContract(contract), null, 2)}\n`;
}

export function contractToYaml(contract: Contract): string {
  return stringify(parseContract(contract), { lineWidth: 100, sortMapEntries: true });
}

export function contractJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(contractSchema, { target: 'draft-2020-12', reused: 'ref' }) as Record<string, unknown>;
}

export { contractSchema, mappingSchema, transformSchema, validationRuleSchema } from './schema.js';
export type * from './types.js';
