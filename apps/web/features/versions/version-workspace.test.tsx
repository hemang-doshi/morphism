import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { VersionWorkspace, type VersionWorkspaceData } from './components/version-workspace';

const data: VersionWorkspaceData = {
  versions: [
    { id: 'draft_2', status: 'draft', semanticVersion: null, checksum: 'sha256:draft', createdAt: '2026-07-14T00:00:00.000Z', publishedAt: null },
    { id: 'published_1', status: 'published', semanticVersion: '1.4.0', checksum: 'sha256:published', createdAt: '2026-06-01T00:00:00.000Z', publishedAt: '2026-06-02T00:00:00.000Z' },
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
    render(<VersionWorkspace data={data} />);
    expect(screen.getByRole('heading', { name: 'Major update recommended' })).toBeInTheDocument();
    expect(screen.getByText('1 breaking change')).toBeInTheDocument();
    expect(screen.getByText('Price conversion changed.')).toBeInTheDocument();
    expect(screen.getByText('v1.4.0')).toBeInTheDocument();
    expect(screen.getByText(/Immutable approved version/)).toBeInTheDocument();
    expect(screen.getByText('Recommended v2.0.0')).toBeInTheDocument();
  });

  it('blocks approval until decisions and tests pass', () => {
    render(<VersionWorkspace data={data} />);
    expect(screen.getByRole('button', { name: 'Approve version' })).toBeDisabled();
    expect(screen.getByText(/1 open clarification/i)).toBeInTheDocument();
    expect(screen.getByText(/blocking tests remain/i)).toBeInTheDocument();
  });

  it('uses the existing approval and publication gates when ready', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    render(
      <VersionWorkspace
        data={{ ...data, review: { ...data.review, clarifications: [], quality: { ...data.review.quality, blocking: false } } }}
        onApprove={onApprove}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Approve version' }));
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ draftId: 'draft_2', semanticVersion: '2.0.0', change: 'major' }));
  });
});
