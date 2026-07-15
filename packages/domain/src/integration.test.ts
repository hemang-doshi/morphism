import { describe, expect, it } from 'vitest';

import {
  deriveIntegrationReadiness,
  decisionResolutionConflictSchema,
  decisionResolutionSchema,
  externalCallPreviewSchema,
  hasSubstantiveContractChanges,
  integrationSummarySchema,
  onboardingStatusSchema,
  verificationRunSchema,
} from './integration.js';

const ready = {
  archived: false,
  setupComplete: true,
  buildInProgress: false,
  openDecisionCount: 0,
  blockingFailureCount: 0,
  hasApprovedVersion: false,
  draftHasSubstantiveChanges: false,
  liveVerificationAvailable: false,
  liveVerificationRequired: false,
  liveVerificationPassed: false,
} as const;

describe('Integration readiness', () => {
  it.each([
    [{ ...ready, archived: true }, ['archived', 'open']],
    [{ ...ready, setupComplete: false }, ['drafting', 'continue_setup']],
    [{ ...ready, buildInProgress: true }, ['drafting', 'continue_setup']],
    [{ ...ready, openDecisionCount: 1 }, ['needs_review', 'review_decisions']],
    [{ ...ready, blockingFailureCount: 1 }, ['tests_failing', 'resolve_tests']],
    [
      { ...ready, hasApprovedVersion: true, draftHasSubstantiveChanges: true },
      ['update_available', 'review_update'],
    ],
    [
      {
        ...ready,
        liveVerificationAvailable: true,
        liveVerificationRequired: true,
        liveVerificationPassed: false,
      },
      ['ready_for_live_verification', 'run_live_verification'],
    ],
    [ready, ['ready', 'approve_version']],
    [{ ...ready, hasApprovedVersion: true }, ['ready', 'download_package']],
  ])('derives the canonical status and next action for %o', (input, expected) => {
    const result = deriveIntegrationReadiness(input);
    expect([result.status, result.nextAction]).toEqual(expected);
  });

  it('uses canonical precedence when several conditions are true', () => {
    expect(
      deriveIntegrationReadiness({
        ...ready,
        openDecisionCount: 2,
        blockingFailureCount: 3,
        hasApprovedVersion: true,
        draftHasSubstantiveChanges: true,
      }),
    ).toEqual({ status: 'needs_review', nextAction: 'review_decisions' });
  });

  it('does not classify publication bookkeeping as an update', () => {
    const published = {
      metadata: { name: 'Catalogue', version: '1.0.0', status: 'published' },
      mappings: [{ id: 'sku', target: 'sku' }],
      approvals: { policy: 'self', records: [{ actor: 'usr_local' }] },
      quality: {
        failure_policy: 'quarantine',
        fixtures: [],
        reconciliation_exceptions: [{ id: 'approved-exception', status: 'approved' }],
      },
      updatedAt: '2026-07-01T00:00:00.000Z',
    };
    const pristineDraft = {
      ...published,
      metadata: { ...published.metadata, version: '1.0.1', status: 'draft' },
      approvals: { policy: 'self', records: [] },
      quality: { ...published.quality, reconciliation_exceptions: [] },
      updatedAt: '2026-07-02T00:00:00.000Z',
    };

    expect(hasSubstantiveContractChanges(published, pristineDraft)).toBe(false);
    expect(
      hasSubstantiveContractChanges(published, {
        ...pristineDraft,
        mappings: [{ id: 'sku', target: 'product.sku' }],
      }),
    ).toBe(true);
  });

  it('preserves legitimate nested updatedAt fields while ignoring publication reconciliation', () => {
    const published = {
      metadata: { name: 'Catalogue', version: '1.0.0', status: 'published' },
      approvals: { policy: 'self', records: [{ actor: 'usr_local' }] },
      mappings: [
        {
          id: 'sku',
          target: 'sku',
          evidence: { updatedAt: '2026-07-01T00:00:00.000Z', source: 'supplier-v1' },
        },
      ],
      updatedAt: '2026-07-01T00:00:00.000Z',
    };
    const reconciledDraft = {
      ...published,
      metadata: { ...published.metadata, version: '1.0.1', status: 'draft' },
      approvals: { ...published.approvals, records: [] },
      updatedAt: '2026-07-02T00:00:00.000Z',
    };

    expect(hasSubstantiveContractChanges(published, reconciledDraft)).toBe(false);
    expect(
      hasSubstantiveContractChanges(published, {
        ...reconciledDraft,
        mappings: [
          {
            ...reconciledDraft.mappings[0],
            evidence: {
              ...reconciledDraft.mappings[0]!.evidence,
              updatedAt: '2026-07-03T00:00:00.000Z',
            },
          },
        ],
      }),
    ).toBe(true);
  });

  it('does not ignore similarly named metadata inside a mapping', () => {
    const previous = {
      metadata: { name: 'Catalogue', version: '1.0.0', status: 'published' },
      approvals: { policy: 'self', records: [] },
      mappings: [
        {
          id: 'sku',
          mappingMetadata: {
            metadata: { status: 'candidate', version: 'supplier-v1' },
          },
        },
      ],
    };
    const current = structuredClone(previous);
    current.mappings[0]!.mappingMetadata.metadata.status = 'confirmed';

    expect(hasSubstantiveContractChanges(previous, current)).toBe(true);
  });
});

describe('Integration public schemas', () => {
  it('validates optimistic decision resolution and conflict state', () => {
    const attempted = decisionResolutionSchema.parse({
      optionId: 'answer',
      expectedDraftChecksum: 'sha256:before',
      answer: true,
    });
    expect(attempted).toMatchObject({ optionId: 'answer', promoteToRule: false, answer: true });
    expect(
      decisionResolutionConflictSchema.safeParse({
        code: 'DRAFT_CHECKSUM_CONFLICT',
        current: { decision: null, draftChecksum: 'sha256:current' },
        attemptedResolution: attempted,
      }).success,
    ).toBe(true);
  });

  it('validates server-generated external call previews for environment-backed credentials', () => {
    expect(
      externalCallPreviewSchema.safeParse({
        environment: 'development',
        method: 'POST',
        endpoint: 'https://api.example.com/v1/messages',
        payload: { purpose: 'connection_test', integrationDataIncluded: false },
        credentialLabel: 'Anthropic · claude-sonnet',
        credentialStorage: 'environment',
        sideEffect: 'Sends a connection verification request.',
        confirmationToken: 'confirmation-token',
        expiresAt: '2026-07-14T01:00:00.000Z',
      }).success,
    ).toBe(true);
  });

  it('rejects fake GitHub actions and invalid onboarding routes', () => {
    const base = {
      id: 'adp_123',
      name: 'Supplier catalogue',
      purpose: 'Normalize supplier products',
      source: null,
      destination: null,
      status: 'ready',
      nextAction: 'download_package',
      openDecisionCount: 0,
      blockingFailureCount: 0,
      warningCount: 0,
      activeDraftVersion: '0.2.0',
      approvedVersion: '0.1.0',
      lastVerifiedAt: null,
      lastExportedAt: null,
      updatedAt: '2026-07-01T00:00:00.000Z',
    };
    expect(integrationSummarySchema.safeParse(base).success).toBe(true);
    expect(
      integrationSummarySchema.safeParse({ ...base, nextAction: 'create_pull_request' }).success,
    ).toBe(true);
    expect(integrationSummarySchema.safeParse({ ...base, nextAction: 'deploy' }).success).toBe(
      false,
    );
    expect(
      onboardingStatusSchema.safeParse({
        providerConfigured: false,
        providerCount: 0,
        integrationCount: 0,
        hasRecoverableCreationDraft: false,
        nextRoute: '/dashboard',
      }).success,
    ).toBe(false);
  });

  it('accepts only checksum-scoped verification evidence with internally consistent counts', () => {
    const run = {
      id: 'verification_1',
      integrationId: 'int_1',
      contractChecksum: `sha256:${'a'.repeat(64)}`,
      kind: 'local',
      environment: null,
      status: 'passed',
      summary: {
        total: 1,
        passed: 1,
        failed: 0,
        warnings: 0,
        checks: [
          {
            id: 'schema',
            name: 'Destination schema',
            status: 'passed',
            blocking: true,
            detail: 'Schema is valid.',
          },
        ],
      },
      createdAt: '2026-07-14T00:00:00.000Z',
      completedAt: '2026-07-14T00:00:01.000Z',
    } as const;

    expect(verificationRunSchema.safeParse(run).success).toBe(true);
    expect(
      verificationRunSchema.safeParse({ ...run, summary: { ...run.summary, total: 2 } }).success,
    ).toBe(false);
    expect(
      verificationRunSchema.safeParse({ ...run, summary: { ...run.summary, passed: 0 } }).success,
    ).toBe(false);
    expect(verificationRunSchema.safeParse({ ...run, contractChecksum: '/tmp/draft' }).success).toBe(
      false,
    );
  });
});
