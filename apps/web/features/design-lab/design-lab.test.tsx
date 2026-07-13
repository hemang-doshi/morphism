import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DesignLab, designDirections } from './design-lab';
import { DESIGN_LAB_SURFACES, designLabFixture } from './fixture';

describe('DesignLab', () => {
  it('compares three distinct directions against one typed, capability-honest fixture', () => {
    render(<DesignLab />);

    expect(screen.getByRole('heading', { name: 'Morphism design lab' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);

    for (const direction of designDirections) {
      const preview = screen.getByRole('article', { name: direction.name });
      expect(preview).toHaveAttribute('data-fixture-version', designLabFixture.fixtureVersion);

      for (const surface of DESIGN_LAB_SURFACES) {
        expect(within(preview).getByTestId(`${direction.id}-${surface}`)).toBeInTheDocument();
      }

      expect(within(preview).getByText(designLabFixture.provider.label)).toBeInTheDocument();
      expect(within(preview).getByText(designLabFixture.integration.name)).toBeInTheDocument();
      expect(within(preview).getByText(designLabFixture.decision.mapping)).toBeInTheDocument();
      expect(within(preview).getByText(designLabFixture.delivery.githubMessage)).toBeInTheDocument();
    }
  });

  it('renders explicit light, dark, compact, and reduced-motion comparison variants', () => {
    render(<DesignLab />);

    const variants = screen.getByRole('region', { name: 'Theme, density, and motion variants' });
    expect(within(variants).getByText('Light · comfortable')).toBeInTheDocument();
    expect(within(variants).getByText('Dark · comfortable')).toBeInTheDocument();
    expect(within(variants).getByText('Light · compact')).toBeInTheDocument();
    expect(within(variants).getByText('Dark · compact · reduced motion')).toBeInTheDocument();
  });

  it('marks only Morphism Precision Compiler as selected', () => {
    render(<DesignLab />);

    const selected = screen.getByRole('article', { name: 'Morphism Precision Compiler' });
    expect(selected).toHaveAttribute('data-selected', 'true');
    expect(within(selected).getByText('Selected direction')).toBeInTheDocument();

    for (const rejectedName of ['Precision Ledger', 'Compiler Atlas']) {
      expect(screen.getByRole('article', { name: rejectedName })).toHaveAttribute(
        'data-selected',
        'false',
      );
    }
  });
});
