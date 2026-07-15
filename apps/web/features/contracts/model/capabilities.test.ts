import { describe, expect, it } from 'vitest';

import {
  contractAcquisitionCapabilities,
  getAvailableContractMethods,
} from './capabilities';

describe('contract acquisition capabilities', () => {
  it('only offers source methods backed by the current local pipeline', () => {
    expect(getAvailableContractMethods('source').map((item) => item.id)).toEqual([
      'file_upload',
      'representative_json',
    ]);
  });

  it('only offers destination methods backed by the current schema pipeline', () => {
    expect(getAvailableContractMethods('destination').map((item) => item.id)).toEqual([
      'json_schema',
      'representative_json',
      'visual_builder',
    ]);
  });

  it('keeps unsupported formats noninteractive and capability-described', () => {
    const unsupported = contractAcquisitionCapabilities.filter((item) => !item.available);

    expect(unsupported.map((item) => item.id)).toEqual([
      'openapi',
      'postman',
      'documentation',
      'database_schema',
      'live_api',
    ]);
    expect(unsupported.every((item) => item.recovery)).toBe(true);
  });
});
