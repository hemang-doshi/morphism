import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CompilerHero } from './components/compiler-hero';
import { ProductArc } from './components/product-arc';

describe('Morphism landing experience', () => {
  it('presents the Integration outcome and mandatory BYOK path', () => {
    render(<CompilerHero />);

    expect(
      screen.getByRole('heading', {
        name: /turn arbitrary partner data into verified, versioned integrations/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /build your first integration/i })).toHaveAttribute(
      'href',
      '/onboarding/provider',
    );
    expect(screen.getByText(/bring your own ai provider/i)).toBeInTheDocument();
    expect(screen.queryByText(/ai optional/i)).not.toBeInTheDocument();
  });

  it('explains the complete contract-to-package arc', () => {
    render(<ProductArc />);

    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('Describe')).toBeInTheDocument();
    expect(screen.getByText('Approve & download')).toBeInTheDocument();
    expect(screen.queryByText(/create pr/i)).not.toBeInTheDocument();
  });
});
