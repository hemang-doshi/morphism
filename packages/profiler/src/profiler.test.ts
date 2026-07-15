import { describe, expect, it } from 'vitest';

import { parseSource } from '@morphism/parsers';

import { profileDataset } from './index.js';

describe('source profiler', () => {
  it('infers types, statistics, identifiers, enums, outliers, locale, PII, and secrets', async () => {
    const rows = Array.from({ length: 25 }, (_, index) => ({
      sku: `SKU-${String(index + 1).padStart(3, '0')}`,
      status: index % 2 ? 'IN_STOCK' : 'OUT',
      price: index === 24 ? '₹99,999.00' : `₹${1_000 + index}.00`,
      email: `person${index}@example.com`,
      api_key: index === 0 ? 'password=correct-horse-battery-staple' : '',
      optional: index % 5 ? 'value' : '',
    }));
    const dataset = await parseSource(Buffer.from(JSON.stringify(rows)), { fileName: 'source.json', mimeType: 'application/json' });
    const profile = profileDataset(dataset, { price: { description: 'Supplier MRP' }, email: { neverShareable: true } });
    expect(profile).toMatchObject({ rowCount: 25, fieldCount: 6 });
    expect(profile.fields.find((field) => field.name === 'sku')).toMatchObject({ candidateIdentifier: true, patterns: ['PREFIXED_IDENTIFIER'] });
    expect(profile.fields.find((field) => field.name === 'status')?.candidateEnum).toBe(true);
    expect(profile.fields.find((field) => field.name === 'price')).toMatchObject({ inferredType: 'decimal', likelyLocale: 'en-IN', description: 'Supplier MRP' });
    expect(profile.fields.find((field) => field.name === 'email')).toMatchObject({ sensitiveKinds: ['email'], neverShareable: true, maskedSamples: ['<EMAIL>', '<EMAIL>', '<EMAIL>', '<EMAIL>', '<EMAIL>'] });
    expect(profile.fields.find((field) => field.name === 'api_key')).toMatchObject({ candidateSecret: true, neverShareable: true });
    expect(profile.outlierRows).toContain(24);
    expect(profile.previewRows[0]?.values.email).toBe('<EMAIL>');
    expect(String(profile.previewRows[0]?.values.api_key)).not.toContain('correct-horse');
    expect(profile.previewRows.length).toBeLessThanOrEqual(1_000);
    expect(profile.fingerprint).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it('applies reviewed type and classification overrides', async () => {
    const dataset = await parseSource(Buffer.from('value\n001\n002'), { fileName: 'source.csv', mimeType: 'text/csv' });
    const profile = profileDataset(dataset, { value: { type: 'string', sensitiveKinds: ['government_id'], neverShareable: true } });
    expect(profile.fields[0]).toMatchObject({ inferredType: 'string', sensitiveKinds: ['government_id'], neverShareable: true });
  });

  it('never persists raw common values for sensitive or never-shareable fields', async () => {
    const dataset = await parseSource(
      Buffer.from(
        JSON.stringify([
          { email: 'person@example.com', private_note: 'launch-codename' },
          { email: 'person@example.com', private_note: 'launch-codename' },
        ]),
      ),
      { fileName: 'source.json', mimeType: 'application/json' },
    );

    const profile = profileDataset(dataset, {
      private_note: { neverShareable: true },
    });

    expect(profile.fields.find((field) => field.name === 'email')?.commonValues).toEqual([
      { value: '<EMAIL>', count: 2 },
    ]);
    expect(profile.fields.find((field) => field.name === 'private_note')?.commonValues).toEqual([
      { value: '<REDACTED>', count: 2 },
    ]);
    expect(JSON.stringify(profile)).not.toContain('person@example.com');
    expect(JSON.stringify(profile)).not.toContain('launch-codename');
  });
});
