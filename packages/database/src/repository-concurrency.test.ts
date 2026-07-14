import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { contractChecksum } from '@morphism/governance';

import {
  createClarification,
  createIntegration,
  getAdapter,
  getContractVersion,
  listClarifications,
  migrateDatabase,
  openDatabase,
  publishContractVersion,
  saveClarificationAnswers,
  saveMappingDraft,
} from './index.js';

let home = '';

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'morphism-concurrency-'));
  process.env.MORPHISM_HOME = home;
  migrateDatabase();
});

afterEach(() => {
  delete process.env.MORPHISM_HOME;
  rmSync(home, { recursive: true, force: true });
});

function decisionStateChecksum(contractId: string): string {
  const draft = getContractVersion(contractId)!.contract;
  const clarifications = listClarifications(contractId).map((item) => ({
    id: item.id,
    status: item.status,
    answeredAt: item.answeredAt,
    answer: item.answer,
  }));
  return contractChecksum({ draft, clarifications });
}

describe('contract repository concurrency', () => {
  it('rejects publication when the active draft checksum changed after review', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const reviewed = getContractVersion(integration.activeDraftVersionId)!;
    const expectedDraftChecksum = contractChecksum(reviewed.contract);
    const changed = {
      ...reviewed.contract,
      context: { notes: 'A newer reviewer changed the draft.' },
    };
    const { sqlite } = openDatabase();
    sqlite
      .prepare('UPDATE contract_versions SET contract_json=? WHERE id=?')
      .run(JSON.stringify(changed), reviewed.id);
    sqlite.close();

    const result = publishContractVersion({
      contractId: reviewed.id,
      semanticVersion: '1.0.0',
      contract: {
        ...reviewed.contract,
        metadata: { name: 'Supplier catalogue', version: '1.0.0', status: 'published' },
      },
      actorId: 'usr_local',
      expectedDraftChecksum,
    });

    expect(result).toBeUndefined();
    expect(getContractVersion(reviewed.id)).toMatchObject({
      status: 'draft',
      contract: changed,
    });
  });

  it('rejects publication when the reviewed version is no longer the active draft', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const reviewed = getContractVersion(integration.activeDraftVersionId)!;
    const replacementId = 'ctv_replacement';
    const { sqlite } = openDatabase();
    sqlite
      .prepare(
        "INSERT INTO contract_versions(id,adapter_id,status,contract_json,source_artifact_id,target_schema_id,created_by,created_at) SELECT ?,adapter_id,'draft',contract_json,source_artifact_id,target_schema_id,created_by,CURRENT_TIMESTAMP FROM contract_versions WHERE id=?",
      )
      .run(replacementId, reviewed.id);
    sqlite
      .prepare('UPDATE adapters SET active_draft_version_id=? WHERE id=?')
      .run(replacementId, integration.id);
    sqlite.close();

    const result = publishContractVersion({
      contractId: reviewed.id,
      semanticVersion: '1.0.0',
      contract: reviewed.contract,
      actorId: 'usr_local',
      expectedDraftChecksum: contractChecksum(reviewed.contract),
    });

    expect(result).toBeUndefined();
    expect(getContractVersion(reviewed.id)?.status).toBe('draft');
    expect(getAdapter(integration.id)?.adapter.activeDraftVersionId).toBe(replacementId);
  });

  it('rejects a stale mapping save after publication and leaves both versions unchanged', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const reviewed = getContractVersion(integration.activeDraftVersionId)!;
    const expectedDraftChecksum = contractChecksum(reviewed.contract);
    const published = publishContractVersion({
      contractId: reviewed.id,
      semanticVersion: '1.0.0',
      contract: {
        ...reviewed.contract,
        metadata: { name: 'Supplier catalogue', version: '1.0.0', status: 'published' },
      },
      actorId: 'usr_local',
      expectedDraftChecksum,
    })!;
    const immutablePublished = structuredClone(published.published.contract);
    const untouchedNextDraft = structuredClone(published.draft.contract);

    const staleSave = (
      saveMappingDraft as unknown as (
        adapterId: string,
        input: { mappings: unknown[]; ignoredSources: Array<{ name: string; reason?: string }> },
        actorId: string,
        precondition: { activeDraftVersionId: string; expectedDraftChecksum: string },
      ) => unknown | undefined
    )(
      integration.id,
      {
        mappings: [
          {
            id: 'stale_mapping',
            target: 'sku',
            sources: ['legacy_sku'],
            status: 'approved',
          },
        ],
        ignoredSources: [],
      },
      'usr_local',
      { activeDraftVersionId: reviewed.id, expectedDraftChecksum },
    );

    expect(staleSave).toBeUndefined();
    expect(getContractVersion(published.published.id)?.contract).toEqual(immutablePublished);
    expect(getContractVersion(published.draft.id)?.contract).toEqual(untouchedNextDraft);
  });

  it('rejects a mapping resolution when clarification state changed after review', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const draftId = integration.activeDraftVersionId;
    const clarification = createClarification({
      contractId: draftId,
      question: 'Which identifier is canonical?',
      reason: 'Two identifiers are present.',
      context: { fields: ['sku', 'item_code'] },
      responseSchema: { type: 'string' },
      sensitivity: 'internal',
      actorId: 'usr_local',
    });
    const reviewedDecisionStateChecksum = decisionStateChecksum(draftId);
    const draftChecksum = contractChecksum(getContractVersion(draftId)!.contract);
    saveClarificationAnswers(
      draftId,
      [
        {
          id: clarification.id,
          answer: 'sku',
          authorLabel: 'Another reviewer',
          answeredAt: '2026-07-14T00:00:00.000Z',
        },
      ],
      'usr_local',
      { expectedDecisionStateChecksum: reviewedDecisionStateChecksum },
    );

    const staleSave = (
      saveMappingDraft as unknown as (
        adapterId: string,
        input: { mappings: unknown[]; ignoredSources: Array<{ name: string; reason?: string }> },
        actorId: string,
        precondition: {
          activeDraftVersionId: string;
          expectedDraftChecksum: string;
          expectedDecisionStateChecksum: string;
        },
      ) => unknown | undefined
    )(
      integration.id,
      {
        mappings: [{ id: 'map_sku', target: 'sku', sources: ['sku'], status: 'approved' }],
        ignoredSources: [],
      },
      'usr_local',
      {
        activeDraftVersionId: draftId,
        expectedDraftChecksum: draftChecksum,
        expectedDecisionStateChecksum: reviewedDecisionStateChecksum,
      },
    );

    expect(staleSave).toBeUndefined();
    expect(getContractVersion(draftId)?.contract).not.toHaveProperty('mappings');
  });

  it('does not let a second publisher mutate an already published version', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const reviewed = getContractVersion(integration.activeDraftVersionId)!;
    const expectedDraftChecksum = contractChecksum(reviewed.contract);
    const first = publishContractVersion({
      contractId: reviewed.id,
      semanticVersion: '1.0.0',
      contract: {
        ...reviewed.contract,
        metadata: { name: 'Supplier catalogue', version: '1.0.0', status: 'published' },
      },
      actorId: 'usr_local',
      expectedDraftChecksum,
    })!;
    const immutable = structuredClone(first.published);

    const raced = publishContractVersion({
      contractId: reviewed.id,
      semanticVersion: '9.9.9',
      contract: { overwritten: true },
      actorId: 'usr_local',
      expectedDraftChecksum,
    });

    expect(raced).toBeUndefined();
    expect(getContractVersion(reviewed.id)).toEqual(immutable);
  });
});

describe('clarification repository concurrency', () => {
  it('rejects a stale answer instead of overwriting an answered clarification', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const clarification = createClarification({
      contractId: integration.activeDraftVersionId,
      question: 'Which identifier is canonical?',
      reason: 'Two identifiers are present.',
      context: { fields: ['sku', 'item_code'] },
      responseSchema: { type: 'string' },
      sensitivity: 'internal',
      actorId: 'usr_local',
    });
    const openDecisionStateChecksum = decisionStateChecksum(clarification.contractVersionId);
    saveClarificationAnswers(
      clarification.contractVersionId,
      [
        {
          id: clarification.id,
          answer: 'sku',
          authorLabel: 'First reviewer',
          answeredAt: '2026-07-14T00:00:00.000Z',
        },
      ],
      'usr_local',
      { expectedDecisionStateChecksum: openDecisionStateChecksum },
    );
    const answeredDecisionStateChecksum = decisionStateChecksum(clarification.contractVersionId);

    expect(() =>
      saveClarificationAnswers(
        clarification.contractVersionId,
        [
          {
            id: clarification.id,
            answer: 'item_code',
            authorLabel: 'Stale reviewer',
            answeredAt: '2026-07-14T00:01:00.000Z',
          },
        ],
        'usr_local',
        { expectedDecisionStateChecksum: answeredDecisionStateChecksum },
      ),
    ).toThrow(/open clarification/i);
    expect(listClarifications(clarification.contractVersionId)[0]).toMatchObject({
      answer: 'sku',
      answeredByLabel: 'First reviewer',
    });
  });

  it('rejects answers for clarifications bound to a published version', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const reviewed = getContractVersion(integration.activeDraftVersionId)!;
    const clarification = createClarification({
      contractId: reviewed.id,
      question: 'Which identifier is canonical?',
      reason: 'Two identifiers are present.',
      context: { fields: ['sku', 'item_code'] },
      responseSchema: { type: 'string' },
      sensitivity: 'internal',
      actorId: 'usr_local',
    });
    const reviewedDecisionStateChecksum = decisionStateChecksum(reviewed.id);
    publishContractVersion({
      contractId: reviewed.id,
      semanticVersion: '1.0.0',
      contract: reviewed.contract,
      actorId: 'usr_local',
      expectedDraftChecksum: contractChecksum(reviewed.contract),
    });

    expect(() =>
      saveClarificationAnswers(
        reviewed.id,
        [
          {
            id: clarification.id,
            answer: 'sku',
            authorLabel: 'Stale reviewer',
            answeredAt: '2026-07-14T00:01:00.000Z',
          },
        ],
        'usr_local',
        { expectedDecisionStateChecksum: reviewedDecisionStateChecksum },
      ),
    ).toThrow(/active mutable draft/i);
    expect(listClarifications(reviewed.id)[0]).toMatchObject({ status: 'open', answer: null });
  });

  it('rejects a clarification resolution when the draft changed after review', () => {
    const integration = createIntegration({ name: 'Supplier catalogue' });
    const draftId = integration.activeDraftVersionId;
    const clarification = createClarification({
      contractId: draftId,
      question: 'Which identifier is canonical?',
      reason: 'Two identifiers are present.',
      context: { fields: ['sku', 'item_code'] },
      responseSchema: { type: 'string' },
      sensitivity: 'internal',
      actorId: 'usr_local',
    });
    const reviewedDecisionStateChecksum = decisionStateChecksum(draftId);
    const current = getContractVersion(draftId)!;
    const changed = { ...current.contract, context: { notes: 'A mapping reviewer changed this.' } };
    const { sqlite } = openDatabase();
    sqlite
      .prepare('UPDATE contract_versions SET contract_json=? WHERE id=?')
      .run(JSON.stringify(changed), draftId);
    sqlite.close();

    expect(() =>
      (
        saveClarificationAnswers as unknown as (
          contractId: string,
          answers: Array<{
            id: string;
            answer: unknown;
            authorLabel: string;
            answeredAt: string;
          }>,
          actorId: string,
          precondition: { expectedDecisionStateChecksum: string },
        ) => unknown
      )(
        draftId,
        [
          {
            id: clarification.id,
            answer: 'sku',
            authorLabel: 'Stale reviewer',
            answeredAt: '2026-07-14T00:01:00.000Z',
          },
        ],
        'usr_local',
        { expectedDecisionStateChecksum: reviewedDecisionStateChecksum },
      ),
    ).toThrow(/decision state changed/i);
    expect(listClarifications(draftId)[0]).toMatchObject({ status: 'open', answer: null });
  });
});
