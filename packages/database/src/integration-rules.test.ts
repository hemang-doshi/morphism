import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  applyIntegrationBuildResult,
  createIntegration,
  createIntegrationRule,
  createIntegrationVerificationRun,
  deleteIntegrationRule,
  getContractVersion,
  getIntegrationRule,
  listIntegrationRuleSnapshots,
  listIntegrationRules,
  listIntegrationVerificationRuns,
  listClarifications,
  migrateDatabase,
  publishContractVersion,
  updateIntegrationRule,
} from './index.js';
import { contractChecksum } from '@morphism/governance';

let home = '';

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'morphism-integration-rules-'));
  process.env.MORPHISM_HOME = home;
  migrateDatabase();
});

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  rmSync(home, { recursive: true, force: true });
});

describe('Integration rule repositories', () => {
  it('applies a provider build atomically, persists decisions and provenance, and rejects stale drafts', () => {
    const integration = createIntegration({ name: 'Atomic provider build' });
    const initial = getContractVersion(integration.activeDraftVersionId)!.contract;
    const expectedDraftChecksum = contractChecksum(initial);
    const build = {
      integrationId: integration.id,
      taskId: 'aitask_atomic_build',
      expectedDraftChecksum,
      proposals: [
        {
          id: 'map_sku',
          target: 'sku',
          sources: ['item_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
          status: 'suggested',
          reversible: 'full',
          lossy: false,
        },
      ],
      clarifications: [
        {
          id: 'clarify_tax',
          question: 'Does amount include tax?',
          targets: ['amount'],
          sources: ['amount', 'tax'],
        },
      ],
      provenance: {
        provider: 'openai',
        model: 'gpt-5-mini',
        promptTemplate: 'mapping-v1',
        contextFingerprint: `sha256:${'a'.repeat(64)}`,
        responseFingerprint: `sha256:${'b'.repeat(64)}`,
      },
      actorId: 'usr_local',
    };

    expect(applyIntegrationBuildResult(build)).toMatchObject({
      kind: 'applied',
      proposalCount: 1,
      clarificationCount: 1,
    });
    const applied = getContractVersion(integration.activeDraftVersionId)!.contract as {
      mappings: Array<Record<string, unknown>>;
      provenance: Record<string, unknown>;
    };
    expect(applied.mappings).toEqual([expect.objectContaining({ id: 'map_sku' })]);
    expect(applied.provenance).toMatchObject({
      ai: {
        suggestions_used: true,
        calls: [
          expect.objectContaining({
            context_fingerprint: `sha256:${'a'.repeat(64)}`,
            response_fingerprint: `sha256:${'b'.repeat(64)}`,
          }),
        ],
      },
    });
    expect(listClarifications(integration.activeDraftVersionId)).toEqual([
      expect.objectContaining({
        mappingRuleId: 'clarify_tax',
        question: 'Does amount include tax?',
        status: 'open',
      }),
    ]);
    expect(applyIntegrationBuildResult(build)).toMatchObject({
      kind: 'already_applied',
      clarificationCount: 1,
    });
    expect(listClarifications(integration.activeDraftVersionId)).toHaveLength(1);

    expect(
      applyIntegrationBuildResult({
        ...build,
        taskId: 'aitask_stale_build',
        expectedDraftChecksum,
      }),
    ).toMatchObject({ kind: 'conflict' });
  });

  it.each([
    {
      name: 'proposal IDs',
      proposals: [
        {
          id: 'duplicate',
          target: 'sku',
          sources: ['item_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
          status: 'suggested',
          reversible: 'full',
          lossy: false,
        },
        {
          id: 'duplicate',
          target: 'name',
          sources: ['item_name'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_name' } },
          status: 'suggested',
          reversible: 'full',
          lossy: false,
        },
      ],
      clarifications: [],
      message: /duplicate build proposal id/i,
    },
    {
      name: 'proposal targets',
      proposals: [
        {
          id: 'first',
          target: 'sku',
          sources: ['item_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
          status: 'suggested',
          reversible: 'full',
          lossy: false,
        },
        {
          id: 'second',
          target: 'sku',
          sources: ['legacy_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'legacy_code' } },
          status: 'suggested',
          reversible: 'full',
          lossy: false,
        },
      ],
      clarifications: [],
      message: /duplicate build proposal target/i,
    },
    {
      name: 'clarification IDs',
      proposals: [],
      clarifications: [
        { id: 'duplicate', question: 'First?', targets: ['sku'], sources: ['item_code'] },
        { id: 'duplicate', question: 'Second?', targets: ['name'], sources: ['item_name'] },
      ],
      message: /duplicate build clarification id/i,
    },
    {
      name: 'artifact IDs across proposals and clarifications',
      proposals: [
        {
          id: 'shared',
          target: 'sku',
          sources: ['item_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
          status: 'suggested',
          reversible: 'full',
          lossy: false,
        },
      ],
      clarifications: [
        { id: 'shared', question: 'Which code?', targets: ['sku'], sources: ['item_code'] },
      ],
      message: /duplicate build artifact id/i,
    },
  ])('rejects duplicate build $name before mutating the draft', ({ name, proposals, clarifications, message }) => {
    const integration = createIntegration({ name: 'Duplicate build boundary' });
    const initial = getContractVersion(integration.activeDraftVersionId)!.contract;
    const expectedDraftChecksum = contractChecksum(initial);

    expect(() =>
      applyIntegrationBuildResult({
        integrationId: integration.id,
        taskId: `aitask_duplicate_${name.replaceAll(' ', '_')}`,
        expectedDraftChecksum,
        proposals,
        clarifications,
        provenance: {
          provider: 'openai',
          model: 'gpt-5-mini',
          promptTemplate: 'mapping-v2',
          contextFingerprint: `sha256:${'a'.repeat(64)}`,
          responseFingerprint: `sha256:${'b'.repeat(64)}`,
        },
      }),
    ).toThrow(message);
    expect(getContractVersion(integration.activeDraftVersionId)!.contract).toEqual(initial);
  });

  it('persists closed rule revisions, snapshots the active draft, and detects conflicts', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const priorVerification = createIntegrationVerificationRun({
      integrationId: integration.id,
      kind: 'local',
      status: 'passed',
      summary: { total: 1, passed: 1 },
    })!;

    const created = createIntegrationRule({
      integrationId: integration.id,
      naturalLanguage: 'Treat blank sku as invalid.',
      structured: {
        kind: 'validation',
        target: 'sku',
        validation: { op: 'required' },
        severity: 'error',
      },
      status: 'active',
      actorId: 'usr_local',
    })!;

    expect(created).toMatchObject({
      integrationId: integration.id,
      revision: 1,
      status: 'active',
    });
    expect(listIntegrationRules(integration.id)).toEqual([created]);
    expect(listIntegrationRuleSnapshots(integration.activeDraftVersionId)).toEqual([
      expect.objectContaining({
        contractVersionId: integration.activeDraftVersionId,
        ruleId: created.id,
        ruleRevision: 1,
        normalized: expect.objectContaining({ status: 'active' }),
      }),
    ]);
    expect(
      (getContractVersion(integration.activeDraftVersionId)?.contract as { validations: unknown[] })
        .validations,
    ).toEqual([
      expect.objectContaining({
        id: `rule_${created.id}`,
        target: 'sku',
        rule: { op: 'required' },
      }),
    ]);
    expect(listIntegrationVerificationRuns(integration.id, { currentChecksumOnly: true })).toEqual(
      [],
    );
    expect(listIntegrationVerificationRuns(integration.id)).toEqual([priorVerification]);

    expect(
      updateIntegrationRule({
        integrationId: integration.id,
        ruleId: created.id,
        expectedRevision: 7,
        naturalLanguage: 'Require sku.',
        structured: {
          kind: 'validation',
          target: 'sku',
          validation: { op: 'required' },
          severity: 'error',
        },
        status: 'active',
        actorId: 'usr_local',
      }),
    ).toEqual({ kind: 'conflict', current: created });

    const updated = updateIntegrationRule({
      integrationId: integration.id,
      ruleId: created.id,
      expectedRevision: 1,
      naturalLanguage: 'Require sku.',
      structured: {
        kind: 'validation',
        target: 'sku',
        validation: { op: 'required' },
        severity: 'warning',
      },
      status: 'active',
      actorId: 'usr_local',
    });
    expect(updated).toMatchObject({ kind: 'updated', value: { revision: 2 } });
    expect(listIntegrationRuleSnapshots(integration.activeDraftVersionId)).toHaveLength(2);
  });

  it('blocks a second active transform rule for an already mapped destination', () => {
    const integration = createIntegration({ name: 'Unique transform target' });
    const first = createIntegrationRule({
      integrationId: integration.id,
      naturalLanguage: 'Copy item code into sku.',
      structured: {
        kind: 'transform',
        target: 'sku',
        sources: ['item_code'],
        transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
        reversible: 'full',
      },
      status: 'active',
    })!;

    let conflict: unknown;
    try {
      createIntegrationRule({
        integrationId: integration.id,
        naturalLanguage: 'Copy the legacy code into sku.',
        structured: {
          kind: 'transform',
          target: 'sku',
          sources: ['legacy_code'],
          transform: { op: 'identity', input: { op: 'field', name: 'legacy_code' } },
          reversible: 'full',
        },
        status: 'active',
      });
    } catch (error) {
      conflict = error;
    }

    expect(conflict).toMatchObject({
      name: 'IntegrationRuleTargetConflictError',
      code: 'INTEGRATION_RULE_TARGET_CONFLICT',
      statusCode: 409,
      target: 'sku',
    });
    expect(listIntegrationRules(integration.id)).toEqual([first]);
    const mappings = (getContractVersion(integration.activeDraftVersionId)!.contract as {
      mappings: Array<Record<string, unknown>>;
    }).mappings;
    expect(mappings).toEqual([
      expect.objectContaining({ id: `rule_${first.id}`, target: 'sku', status: 'approved' }),
    ]);
  });

  it('rolls back an active transform-rule update that would collide with another destination mapping', () => {
    const integration = createIntegration({ name: 'Unique transform update' });
    createIntegrationRule({
      integrationId: integration.id,
      naturalLanguage: 'Copy item code into sku.',
      structured: {
        kind: 'transform',
        target: 'sku',
        sources: ['item_code'],
        transform: { op: 'identity', input: { op: 'field', name: 'item_code' } },
        reversible: 'full',
      },
      status: 'active',
    });
    const second = createIntegrationRule({
      integrationId: integration.id,
      naturalLanguage: 'Copy item name into name.',
      structured: {
        kind: 'transform',
        target: 'name',
        sources: ['item_name'],
        transform: { op: 'identity', input: { op: 'field', name: 'item_name' } },
        reversible: 'full',
      },
      status: 'active',
    })!;

    expect(() =>
      updateIntegrationRule({
        integrationId: integration.id,
        ruleId: second.id,
        expectedRevision: second.revision,
        naturalLanguage: 'Copy item name into sku.',
        structured: {
          kind: 'transform',
          target: 'sku',
          sources: ['item_name'],
          transform: { op: 'identity', input: { op: 'field', name: 'item_name' } },
          reversible: 'full',
        },
        status: 'active',
      }),
    ).toThrow(/already has an approved mapping/i);
    expect(getIntegrationRule(integration.id, second.id)).toEqual(second);
    const mappings = (getContractVersion(integration.activeDraftVersionId)!.contract as {
      mappings: Array<Record<string, unknown>>;
    }).mappings;
    expect(mappings.map((mapping) => mapping.target)).toEqual(['sku', 'name']);
  });

  it('never mutates a published version and hard-deletes only unconfirmed rules', () => {
    const integration = createIntegration({ name: 'Versioned rules' });
    const original = getContractVersion(integration.activeDraftVersionId)!;
    const published = publishContractVersion({
      contractId: original.id,
      semanticVersion: '1.0.0',
      contract: {
        ...original.contract,
        metadata: {
          ...(original.contract.metadata as Record<string, unknown>),
          version: '1.0.0',
          status: 'published',
        },
      },
      actorId: 'usr_local',
      expectedDraftChecksum: contractChecksum(original.contract),
    })!;
    const immutable = structuredClone(published.published.contract);

    const active = createIntegrationRule({
      integrationId: integration.id,
      naturalLanguage: 'Require sku.',
      structured: {
        kind: 'validation',
        target: 'sku',
        validation: { op: 'required' },
        severity: 'error',
      },
      status: 'active',
    })!;
    expect(deleteIntegrationRule(integration.id, active.id, 'usr_local')).toEqual({
      kind: 'immutable',
      current: active,
    });
    expect(getContractVersion(published.published.id)?.contract).toEqual(immutable);

    const pending = createIntegrationRule({
      integrationId: integration.id,
      naturalLanguage: 'Use local time for dates.',
      structured: null,
      status: 'needs_confirmation',
    })!;
    expect(deleteIntegrationRule(integration.id, pending.id, 'usr_local')).toEqual({
      kind: 'deleted',
    });
    expect(listIntegrationRules(integration.id)).toEqual([active]);
  });
});
