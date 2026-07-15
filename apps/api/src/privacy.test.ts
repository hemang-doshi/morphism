import { describe, expect, it } from 'vitest';

import { contractSchema } from '@morphism/contract';

import {
  sanitizeClarificationForBrowser,
  sanitizeContractForBrowser,
  presentExecutionForBrowser,
  presentSourceForBrowser,
  sanitizeJsonSchemaForBrowser,
  sanitizeTestResultsForBrowser,
  sanitizeProfileForBrowser,
} from './privacy.js';

describe('browser privacy presenters', () => {
  it('removes raw enum and numeric drift values for actors without raw-data access', () => {
    const contract = {
      metadata: { name: 'Catalogue' },
      tests: {
        fixtures: [
          {
            input: '/Users/private/morphism/fixtures/input.json',
            expected: '/Users/private/morphism/fixtures/expected.json',
          },
        ],
      },
      quality: {
        fixtures: [
          {
            id: 'golden',
            name: 'Golden row',
            input: [{ email: 'person@example.com' }],
            expected: [{ contact: { email: 'person@example.com' } }],
            accepted: true,
          },
        ],
      },
      drift: {
        findings: [
          {
            kind: 'enum_added',
            field: 'country',
            before: ['US'],
            after: ['IN'],
            summary: 'country contains a new enum value.',
          },
          {
            kind: 'null_rate_shift',
            field: 'price',
            before: 0.1,
            after: 0.8,
            summary: 'price null rate changed.',
          },
          {
            kind: 'type_changed',
            field: 'quantity',
            before: 'string',
            after: 'integer',
            summary: 'quantity changed type.',
          },
        ],
      },
    };

    const redacted = sanitizeContractForBrowser(contract, false) as typeof contract;
    expect(redacted.drift.findings[0]).not.toHaveProperty('before');
    expect(redacted.drift.findings[0]).not.toHaveProperty('after');
    expect(redacted.drift.findings[1]).not.toHaveProperty('before');
    expect(redacted.drift.findings[1]).not.toHaveProperty('after');
    expect(redacted.drift.findings[2]).toMatchObject({ before: 'string', after: 'integer' });
    expect(redacted.quality.fixtures).toEqual([]);
    expect(JSON.stringify(redacted)).not.toContain('"IN"');
    expect(JSON.stringify(redacted)).not.toContain('person@example.com');
    expect(JSON.stringify(redacted)).not.toContain('/Users/private');
    const rawAuthorized = sanitizeContractForBrowser(contract, true) as typeof contract;
    expect(rawAuthorized.quality).toEqual(contract.quality);
    expect(rawAuthorized.tests.fixtures).toEqual([]);
  });

  it('removes fixture outputs and clarification samples from restricted responses', () => {
    const tests = [
      {
        id: 'golden',
        status: 'failed',
        expected: [{ id: 'expected-private-value' }],
        actual: [{ id: 'actual-private-value' }],
      },
    ];
    const clarification = {
      id: 'clr_1',
      answer: 'private-answer',
      responseSchema: { type: 'string', enum: ['private-answer'] },
      context: {
        field: 'email',
        sample: 'person@example.com',
        nested: { previewRows: [{ email: 'person@example.com' }], rationale: 'confirm format' },
      },
    };

    expect(sanitizeTestResultsForBrowser(tests, false)[0]).toEqual({
      id: 'golden',
      status: 'failed',
    });
    expect(sanitizeTestResultsForBrowser(tests, true)).toEqual(tests);
    expect(sanitizeClarificationForBrowser(clarification, false)).toEqual({
      id: 'clr_1',
      responseSchema: { type: 'string' },
      context: { field: 'email' },
    });
    expect(sanitizeClarificationForBrowser(clarification, true)).toEqual(clarification);
  });

  it('replaces restricted clarification prose and context for raw-data-denied actors', () => {
    const clarification = {
      id: 'clr_restricted',
      question: 'PRIVATE_QUESTION_MARKER',
      reason: 'PRIVATE_REASON_MARKER',
      sensitivity: 'restricted',
      answer: 'PRIVATE_ANSWER_MARKER',
      responseSchema: { type: 'string', enum: ['PRIVATE_ENUM_MARKER'] },
      context: { field: 'partner_id', reason: 'PRIVATE_CONTEXT_MARKER' },
    };

    const redacted = sanitizeClarificationForBrowser(clarification, false);
    expect(redacted).toEqual({
      id: 'clr_restricted',
      question: 'A restricted clarification requires an authorized reviewer.',
      reason: 'Restricted business context is hidden by the workspace privacy policy.',
      sensitivity: 'restricted',
      responseSchema: { type: 'string' },
      context: {},
    });
    expect(JSON.stringify(redacted)).not.toContain('PRIVATE_');
    expect(sanitizeClarificationForBrowser(clarification, true)).toEqual(clarification);
  });

  it('never presents runtime-owned filesystem paths in execution responses', () => {
    const execution = {
      id: 'exe_1',
      status: 'completed',
      outputPath: '/private/morphism/output.json',
      reportJsonPath: '/private/morphism/report.json',
      reportHtmlPath: '/private/morphism/report.html',
      lineagePath: '/private/morphism/lineage.ndjson',
      rejectedPath: '/private/morphism/rejected.json',
      error: { code: 'ENOENT', message: 'Missing /private/morphism/input.json' },
    };

    expect(presentExecutionForBrowser(execution)).toEqual({
      id: 'exe_1',
      status: 'completed',
      artifacts: {
        output: true,
        report: true,
        html: true,
        lineage: true,
        rejected: true,
      },
      error: { code: 'ENOENT', message: 'Execution processing failed.' },
    });
  });

  it('removes source processing paths and representative destination values', () => {
    const source = presentSourceForBrowser(
      {
        id: 'src_1',
        encryptedPath: '/private/morphism/source.enc',
        profile: null,
        error: { code: 'ENOENT', message: 'Missing /private/morphism/source.csv' },
      },
      true,
    );
    expect(source).toEqual({
      id: 'src_1',
      profile: null,
      error: { code: 'ENOENT', message: 'Source processing failed.' },
    });

    const schema = {
      type: 'object',
      properties: {
        email: {
          type: 'string',
          examples: ['person@example.com'],
          default: 'person@example.com',
          description: 'Contact address',
        },
      },
    };
    expect(sanitizeJsonSchemaForBrowser(schema, false)).toEqual({
      type: 'object',
      properties: { email: { type: 'string', description: 'Contact address' } },
    });
    expect(sanitizeJsonSchemaForBrowser(schema, true)).toEqual(schema);
  });

  it('removes observed source values for actors without raw-data access', () => {
    const profile = {
      fingerprint: 'sha256:private-profile',
      fields: [
        {
          name: 'email',
          observed_values: ['person@example.com'],
          observedValues: ['person@example.com'],
          commonValues: [{ value: 'person@example.com', count: 1 }],
        },
      ],
      previewRows: [{ email: 'person@example.com' }],
    };

    expect(JSON.stringify(sanitizeProfileForBrowser(profile, false))).not.toContain(
      'person@example.com',
    );
    expect(sanitizeProfileForBrowser(profile, true)).toEqual(profile);
  });

  it('keeps browser-presented contracts schema-valid while removing value-bearing fixtures', () => {
    const contract = {
      spec: 'morphism.contract.v1',
      metadata: { name: 'Catalogue', version: '1.0.0', status: 'draft' },
      source: {
        format: 'json',
        fingerprint: 'sha256:source',
        fields: {
          email: {
            type: 'string',
            observed_values: ['person@example.com'],
          },
        },
      },
      target: { fingerprint: 'sha256:target', required_fields: ['email'] },
      mappings: [],
      validations: [],
      reconciliation: [],
      tests: {
        fixtures: [{ input: '/private/input.json', expected: '/private/expected.json' }],
        requirements: { deterministic_rerun: true, mapping_completeness: true },
      },
      quality: {
        failure_policy: 'quarantine',
        fixtures: [
          {
            id: 'private',
            name: 'Private row',
            input: [{ email: 'person@example.com' }],
            expected: [{ email: 'person@example.com' }],
            origin: 'golden',
            accepted: true,
          },
        ],
        reconciliation_exceptions: [],
      },
      approvals: { policy: 'self', records: [] },
      compatibility: {},
      provenance: { generated_by: 'morphism', application_version: '0.1.0' },
    };

    const safe = sanitizeContractForBrowser(contract, false);
    expect(contractSchema.safeParse(safe).success).toBe(true);
    expect(safe.tests.fixtures).toEqual([]);
    expect(safe.quality.fixtures).toEqual([]);
    expect(safe.source.fields.email).not.toHaveProperty('observed_values');
    expect(JSON.stringify(safe)).not.toContain('person@example.com');
    expect(JSON.stringify(safe)).not.toContain('/private');
  });
});
