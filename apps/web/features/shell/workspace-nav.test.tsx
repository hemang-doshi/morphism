// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceNav } from '@/app/workspace-nav';

describe('legacy WorkspaceNav compatibility', () => {
  beforeEach(() => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  });

  afterEach(cleanup);

  it('uses the new product destinations while legacy routes migrate', () => {
    render(<WorkspaceNav active="audit" />);

    const navigation = screen.getByRole('navigation', { name: 'Workspace' });
    expect(within(navigation).getAllByRole('link').map((link) => link.textContent?.trim())).toEqual([
      'Integrations',
      'Connections',
      'Activity',
      'Settings',
    ]);
    expect(within(navigation).getByRole('link', { name: 'Activity' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
