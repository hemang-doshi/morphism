import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { VersionWorkspace, type VersionWorkspaceData } from './components/version-workspace';

const personalSession = {
  workspace: { id: 'org_local', name: 'Morphism', mode: 'personal' as const, policy: { approval: 'self' as const } },
  actor: { id: 'usr_local', email: 'local@morphism.dev', displayName: 'Local owner', role: 'owner' as const, rawDataAccess: true },
};

const teamSession = {
  workspace: { id: 'org_local', name: 'Morphism', mode: 'team' as const, policy: { approval: 'one_reviewer' as const } },
  actor: { id: 'usr_author', email: 'author@morphism.dev', displayName: 'Draft author', role: 'owner' as const, rawDataAccess: true },
};

const data: VersionWorkspaceData = {
  versions: [
    { id: 'draft_2', status: 'draft', semanticVersion: null, checksum: null, createdBy: 'usr_author', createdAt: '2026-07-14T00:00:00.000Z', publishedAt: null },
    { id: 'published_1', status: 'published', semanticVersion: '1.4.0', checksum: 'sha256:published', createdBy: 'usr_author', createdAt: '2026-06-01T00:00:00.000Z', publishedAt: '2026-06-02T00:00:00.000Z' },
  ],
  review: {
    draftId: 'draft_2',
    draftChecksum: 'sha256:draft',
    changes: [
      { kind: 'mapping', path: 'mappings.price', change: 'changed', breaking: true, summary: 'Price conversion changed.' },
      { kind: 'validation', path: 'validations.currency', change: 'added', breaking: false, summary: 'Currency is now required.' },
    ],
    recommendation: { change: 'major', version: '2.0.0', reasons: ['Price conversion changed.'] },
    approvals: [],
    clarifications: [{ id: 'clarification_1', status: 'open' }],
    quality: { tests: [], blocking: true, reconciliation: [], exceptions: [] },
  },
};

describe('Versions workspace', () => {
  it('puts business impact before technical diffs and marks approved versions immutable', () => {
    render(<VersionWorkspace data={data} integrationId="integration_1" />);
    expect(screen.getByRole('heading', { name: 'Major update recommended' })).toBeInTheDocument();
    expect(screen.getByText('1 breaking change')).toBeInTheDocument();
    expect(screen.getByText('Price conversion changed.')).toBeInTheDocument();
    expect(screen.getByText('v1.4.0')).toBeInTheDocument();
    expect(screen.getByText(/Immutable approved version/)).toBeInTheDocument();
    expect(screen.getByText(/Mutable until approval · sha256:draft/)).toBeInTheDocument();
    expect(screen.getByText('Recommended v2.0.0')).toBeInTheDocument();
  });

  it('blocks approval until decisions and tests pass', () => {
    render(<VersionWorkspace data={data} integrationId="integration_1" />);
    expect(screen.queryByRole('button', { name: 'Approve version' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resolve clarification' })).toHaveAttribute(
      'href',
      '/integrations/integration_1/decisions',
    );
    expect(screen.getByText(/1 open clarification/i)).toBeInTheDocument();
    expect(screen.getByText(/blocking tests remain/i)).toBeInTheDocument();
  });

  it('uses the existing approval and publication gates when ready', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    render(
      <VersionWorkspace
        data={{ ...data, review: { ...data.review, clarifications: [], quality: { ...data.review.quality, blocking: false } } }}
        integrationId="integration_1"
        session={personalSession}
        onApprove={onApprove}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Approve version' }));
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ draftId: 'draft_2', expectedDraftChecksum: 'sha256:draft', semanticVersion: '2.0.0', change: 'major' }));
  });

  it('lets a team mapper request review as an independent transition', async () => {
    const user = userEvent.setup();
    const onRequestApproval = vi.fn();
    render(
      <VersionWorkspace
        data={{ ...data, review: { ...data.review, clarifications: [], quality: { ...data.review.quality, blocking: false } } }}
        integrationId="integration_1"
        session={{ ...teamSession, actor: { ...teamSession.actor, role: 'mapper' } }}
        onRequestApproval={onRequestApproval}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Request approval' }));
    expect(onRequestApproval).toHaveBeenCalledWith(expect.objectContaining({
      draftId: 'draft_2',
      expectedDraftChecksum: 'sha256:draft',
    }));
    expect(screen.queryByRole('button', { name: 'Approve review' })).not.toBeInTheDocument();
  });

  it('does not offer an impossible self-review to the team draft author', () => {
    render(
      <VersionWorkspace
        data={{
          ...data,
          versions: data.versions.map((version) => version.id === 'draft_2' ? { ...version, status: 'in_review' } : version),
          review: { ...data.review, clarifications: [], quality: { ...data.review.quality, blocking: false } },
        }}
        integrationId="integration_1"
        session={teamSession}
      />,
    );

    expect(screen.getByText(/You authored this draft/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve review' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish version' })).not.toBeInTheDocument();
  });

  it('lets an independent reviewer approve or reject with a reason', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn();
    const reviewData: VersionWorkspaceData = {
      ...data,
      versions: data.versions.map((version) => version.id === 'draft_2' ? { ...version, status: 'in_review' } : version),
      review: { ...data.review, clarifications: [], quality: { ...data.review.quality, blocking: false } },
    };
    render(
      <VersionWorkspace
        data={reviewData}
        integrationId="integration_1"
        session={{ ...teamSession, actor: { ...teamSession.actor, id: 'usr_reviewer', role: 'reviewer' } }}
        onReview={onReview}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Approve review' }));
    expect(onReview).toHaveBeenCalledWith(
      'approved',
      'Approved from the Integration version workspace.',
      expect.objectContaining({ draftId: 'draft_2', expectedDraftChecksum: 'sha256:draft' }),
    );

    await user.type(screen.getByRole('textbox', { name: 'Review comment' }), 'Currency evidence is incomplete.');
    await user.click(screen.getByRole('button', { name: 'Reject review' }));
    expect(onReview).toHaveBeenCalledWith(
      'rejected',
      'Currency evidence is incomplete.',
      expect.objectContaining({ draftId: 'draft_2', expectedDraftChecksum: 'sha256:draft' }),
    );
  });

  it('lets an owner publish only after a different actor approved the current checksum', async () => {
    const user = userEvent.setup();
    const onPublish = vi.fn();
    render(
      <VersionWorkspace
        data={{
          ...data,
          versions: data.versions.map((version) => version.id === 'draft_2' ? { ...version, status: 'in_review' } : version),
          review: {
            ...data.review,
            approvals: [{
              id: 'apr_1',
              contractVersionId: 'draft_2',
              actorId: 'usr_reviewer',
              actorRole: 'reviewer',
              decision: 'approved',
              comment: '',
              contractChecksum: 'sha256:draft',
              selfApproval: false,
              createdAt: '2026-07-14T01:00:00.000Z',
            }],
            clarifications: [],
            quality: { ...data.review.quality, blocking: false },
          },
        }}
        integrationId="integration_1"
        session={teamSession}
        onPublish={onPublish}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Publish version' }));
    expect(onPublish).toHaveBeenCalledWith(expect.objectContaining({ semanticVersion: '2.0.0' }));
  });
});
