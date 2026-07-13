import '@testing-library/jest-dom/vitest';

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IntegrationDecision } from '@morphism/domain';
import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/features/shared/api/client';

import { DecisionWorkspace } from './components/decision-workspace';
import {
  filterDecisions,
  presentEvidenceValue,
  type DecisionFilter,
} from './model/presentation';

const amountDecision: IntegrationDecision = {
  id: 'mapping:net-amount',
  integrationId: 'integration_1',
  title: 'Choose the pre-tax amount',
  question: 'Does AMT include tax?',
  category: 'business_ambiguity',
  severity: 'blocking',
  status: 'open',
  recommendation: {
    id: 'net',
    label: 'Use NET_AMT',
    description: 'Map NET_AMT to pricing.netAmount.',
    recommended: true,
  },
  options: [
    {
      id: 'net',
      label: 'Use NET_AMT',
      description: 'Map NET_AMT to pricing.netAmount.',
      recommended: true,
    },
    {
      id: 'gross',
      label: 'Use AMT',
      description: 'Map the gross amount and preserve the tax-inclusive behavior.',
      recommended: false,
    },
    {
      id: 'defer',
      label: 'Keep unresolved',
      description: 'Leave this decision open and block approval.',
      recommended: false,
    },
  ],
  sourceRefs: [
    { path: 'NET_AMT', label: 'NET_AMT' },
    { path: 'AMT', label: 'AMT' },
  ],
  destinationRefs: [{ path: 'pricing.netAmount', label: 'pricing.netAmount' }],
  evidence: [
    { label: 'Destination requirement', value: 'The destination description says pre-tax.' },
    { label: 'Authorization token', value: 'Bearer secret-value-that-must-not-render' },
  ],
  consequences: [
    { optionId: 'net', description: 'Price calculations remain pre-tax.' },
    { optionId: 'gross', description: 'Downstream totals may include tax twice.' },
    { optionId: 'defer', description: 'Version approval remains blocked.' },
  ],
  affectedArtifacts: [
    { kind: 'mapping', id: 'pricing.netAmount' },
    { kind: 'test', id: 'price-fixture' },
  ],
  canPromoteToRule: true,
};

const timezoneDecision: IntegrationDecision = {
  ...amountDecision,
  id: 'mapping:timezone',
  title: 'Choose a timezone fallback',
  question: 'Which timezone applies when the source timestamp has no offset?',
  category: 'missing_context',
  severity: 'warning',
  recommendation: {
    id: 'kolkata',
    label: 'Assume Asia/Kolkata',
    description: 'Normalize local supplier timestamps from Asia/Kolkata to UTC.',
    recommended: true,
  },
  options: [
    {
      id: 'kolkata',
      label: 'Assume Asia/Kolkata',
      description: 'Normalize local supplier timestamps from Asia/Kolkata to UTC.',
      recommended: true,
    },
    {
      id: 'reject',
      label: 'Reject missing offsets',
      description: 'Fail records whose timestamp has no timezone offset.',
      recommended: false,
    },
    {
      id: 'defer',
      label: 'Keep unresolved',
      description: 'Leave this decision open without changing the active draft.',
      recommended: false,
    },
  ],
  sourceRefs: [{ path: 'updated_at', label: 'updated_at' }],
  destinationRefs: [{ path: 'updatedAt', label: 'updatedAt' }],
  evidence: [{ label: 'Source pattern', value: 'yyyy-MM-dd HH:mm:ss' }],
  consequences: [
    { optionId: 'kolkata', description: 'Morphism records the timezone assumption.' },
    { optionId: 'reject', description: 'Rows without offsets fail local verification.' },
    { optionId: 'defer', description: 'The decision remains open.' },
  ],
};

const decisions = [amountDecision, timezoneDecision];

describe('decision presentation', () => {
  it.each<[DecisionFilter, string[]]>([
    ['all', [amountDecision.id, timezoneDecision.id]],
    ['business_ambiguity', [amountDecision.id]],
    ['missing_context', [timezoneDecision.id]],
    ['risk', []],
  ])('filters the shared decision list by %s', (filter, expected) => {
    expect(filterDecisions(decisions, filter, '').map((item) => item.id)).toEqual(expected);
  });

  it('removes secret-shaped evidence even if a presenter regression passes it through', () => {
    expect(presentEvidenceValue('Authorization token', 'Bearer abcdefghijklmnop')).toBe(
      'Sensitive value removed',
    );
    expect(presentEvidenceValue('Pattern', '^[A-Z]{2}$')).toBe('^[A-Z]{2}$');
  });
});

describe('DecisionWorkspace', () => {
  it('opens a decision addressed by a Canvas or Activity deep link', () => {
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum="sha256:draft-1"
        initialDecisionId={timezoneDecision.id}
        onOpenCanvas={vi.fn()}
        onRefresh={vi.fn()}
        onResolve={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: timezoneDecision.question })).toBeInTheDocument();
  });

  it('renders an exception queue and a consequential focused inspector', () => {
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum="sha256:draft-1"
        onOpenCanvas={vi.fn()}
        onRefresh={vi.fn()}
        onResolve={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Does AMT include tax?' })).toBeInTheDocument();
    expect(screen.getByText('Decision 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Morphism recommends')).toBeInTheDocument();
    expect(screen.getByText('Price calculations remain pre-tax.')).toBeInTheDocument();
    expect(screen.getAllByText('pricing.netAmount')).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Accept recommendation' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /skip/i })).not.toBeInTheDocument();
  });

  it('keeps the focused inspector inside the active queue filter', async () => {
    const user = userEvent.setup();
    const risk = { ...timezoneDecision, category: 'risk' as const };
    render(
      <DecisionWorkspace
        decisions={[amountDecision, risk]}
        draftChecksum="sha256:draft-1"
        onOpenCanvas={vi.fn()}
        onRefresh={vi.fn()}
        onResolve={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Risk' }));
    expect(screen.getByRole('heading', { name: risk.question })).toBeInTheDocument();
  });

  it('supports scoped J/K/A/E/C shortcuts while ignoring form input', async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn().mockResolvedValue({
      applied: true,
      decision: { ...timezoneDecision, status: 'resolved' },
      draftChecksum: 'sha256:draft-2',
    });
    const onOpenCanvas = vi.fn();
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum="sha256:draft-1"
        onOpenCanvas={onOpenCanvas}
        onRefresh={vi.fn()}
        onResolve={onResolve}
      />,
    );

    await user.keyboard('j');
    expect(screen.getByRole('heading', { name: timezoneDecision.question })).toBeInTheDocument();
    await user.keyboard('k');
    expect(screen.getByRole('heading', { name: amountDecision.question })).toBeInTheDocument();
    await user.keyboard('e');
    expect(screen.getByRole('dialog', { name: 'Evidence for Does AMT include tax?' })).toBeVisible();
    await user.keyboard('{Escape}');
    await user.keyboard('c');
    expect(onOpenCanvas).toHaveBeenCalledWith(amountDecision.id);

    const ruleCheckbox = screen.getByRole('checkbox', { name: /save this answer/i });
    ruleCheckbox.focus();
    await user.keyboard('a');
    expect(onResolve).not.toHaveBeenCalled();
    await user.tab();
    await user.keyboard('a');
    await waitFor(() => expect(onResolve).toHaveBeenCalledTimes(1));
    expect(onResolve).toHaveBeenCalledWith({
      decisionId: amountDecision.id,
      optionId: 'net',
      promoteToRule: false,
      expectedDraftChecksum: 'sha256:draft-1',
    });
  });

  it('uses the server-listed defer option without claiming the decision was skipped', async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn().mockResolvedValue({
      applied: false,
      decision: timezoneDecision,
      draftChecksum: 'sha256:draft-1',
    });
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum="sha256:draft-1"
        onOpenCanvas={vi.fn()}
        onRefresh={vi.fn()}
        onResolve={onResolve}
      />,
    );

    await user.click(screen.getByRole('button', { name: timezoneDecision.title }));
    expect(screen.queryByRole('button', { name: /skip/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep unresolved' }));
    expect(onResolve).toHaveBeenCalledWith({
      decisionId: timezoneDecision.id,
      optionId: 'defer',
      promoteToRule: false,
      expectedDraftChecksum: 'sha256:draft-1',
    });
    expect(await screen.findByText('Decision left open.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: timezoneDecision.title })).toHaveTextContent('Open');
  });

  it('shows redacted evidence and never exposes the raw provider-like value', async () => {
    const user = userEvent.setup();
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum="sha256:draft-1"
        onOpenCanvas={vi.fn()}
        onRefresh={vi.fn()}
        onResolve={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Explain evidence' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Sensitive value removed')).toBeInTheDocument();
    expect(within(dialog).queryByText(/secret-value/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/chain.of.thought/i)).not.toBeInTheDocument();
  });

  it('rolls back a 409 conflict and preserves the attempted resolution for retry', async () => {
    const user = userEvent.setup();
    const onResolve = vi
      .fn()
      .mockRejectedValue(new ApiError('The active draft changed.', 409));
    const onRefresh = vi.fn();
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum="sha256:draft-1"
        onOpenCanvas={vi.fn()}
        onRefresh={onRefresh}
        onResolve={onResolve}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Accept recommendation' }));

    expect(await screen.findByText('This decision was not saved.')).toBeInTheDocument();
    expect(screen.getByText(/your attempted answer, Use NET_AMT, is preserved/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: amountDecision.title })).toHaveTextContent('Open');
    await user.click(screen.getByRole('button', { name: 'Reload current draft' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('keeps a resolved decision in full review without rendering an unsupported undo control', async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn().mockResolvedValue({
      applied: true,
      decision: null,
      draftChecksum: 'sha256:draft-2',
    });
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum="sha256:draft-1"
        onOpenCanvas={vi.fn()}
        onRefresh={vi.fn()}
        onResolve={onResolve}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Accept recommendation' }));
    expect(await screen.findByText('Decision resolved.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Full review' }));
    expect(screen.getByRole('button', { name: amountDecision.title })).toHaveTextContent('Resolved');
  });

  it('does not allow a mutation without a server-provided draft checksum', () => {
    render(
      <DecisionWorkspace
        decisions={decisions}
        draftChecksum={null}
        onOpenCanvas={vi.fn()}
        onRefresh={vi.fn()}
        onResolve={vi.fn()}
      />,
    );

    expect(screen.getByText('Decision safety check unavailable.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept recommendation' })).toBeDisabled();
  });
});
