import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ProductPreview } from './components/product-preview';

describe('landing product preview', () => {
  it('uses real product copy without presenting non-functional controls', () => {
    render(<ProductPreview />);

    expect(screen.getByText('Timezone for placed_at')).toBeInTheDocument();
    expect(screen.getByText('Accept recommendation')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
