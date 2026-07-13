import '@testing-library/jest-dom/vitest';

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ConnectionsPage } from './components/connections-page';

describe('Connections workspace', () => {
  it('presents only the local file and schema capabilities that exist today', () => {
    render(<ConnectionsPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'Connections' })).toBeInTheDocument();
    const localInputs = screen.getByRole('region', { name: 'Local source inputs' });
    for (const format of ['CSV', 'TSV', 'XLSX', 'JSON', 'NDJSON', 'Pasted representative JSON']) {
      expect(within(localInputs).getByText(format)).toBeInTheDocument();
    }

    const destinations = screen.getByRole('region', { name: 'Destination contracts' });
    for (const method of ['JSON Schema', 'Representative JSON', 'Visual schema builder']) {
      expect(within(destinations).getByText(method)).toBeInTheDocument();
    }
  });

  it('is explicit about unavailable business connectors and has no dead creation control', () => {
    render(<ConnectionsPage />);

    expect(screen.getByText(/business API and database connectors are not available/i)).toBeInTheDocument();
    expect(screen.getAllByText('Not available in this build').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /new connection/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /new connection/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Connected$/)).not.toBeInTheDocument();
  });

  it('links BYOK provider configuration and Integration contract acquisition to real routes', () => {
    render(<ConnectionsPage />);

    expect(screen.getByRole('link', { name: 'Manage AI provider' })).toHaveAttribute(
      'href',
      '/settings?section=providers',
    );
    expect(screen.getByRole('link', { name: 'Start an Integration' })).toHaveAttribute(
      'href',
      '/integrations/new',
    );
    expect(screen.getByText(/provider credentials are write-only/i)).toBeInTheDocument();
  });
});
