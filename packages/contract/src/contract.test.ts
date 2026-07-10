import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { contractJsonSchema, contractToJson, contractToYaml, parseContractJson, parseContractYaml } from './index.js';

const fixture = readFileSync(new URL('../../../examples/supplier-catalogue/contract.yaml', import.meta.url), 'utf8');

describe('portable contract', () => {
  it('round-trips canonical YAML through canonical JSON and YAML', () => {
    const contract = parseContractYaml(fixture);
    expect(parseContractJson(contractToJson(contract))).toEqual(contract);
    expect(parseContractYaml(contractToYaml(contract))).toEqual(contract);
  });

  it('exports the formal specification as JSON Schema', () => {
    const schema = contractJsonSchema();
    expect(schema).toMatchObject({ $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object' });
    expect(JSON.stringify(schema)).toContain('morphism.contract.v1');
  });

  it('rejects duplicate YAML keys and unsupported operations', () => {
    expect(() => parseContractYaml(fixture.replace('name: canonical-supplier-catalogue', 'name: one\n  name: two'))).toThrow();
    expect(() => parseContractYaml(fixture.replace('op: trim', 'op: javascript'))).toThrow();
  });
});
