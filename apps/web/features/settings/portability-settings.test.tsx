// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  PortabilitySettings,
  type PortabilityClient,
} from './portability-settings';

const projects = [
  {
    id: 'project_1',
    name: 'Supplier collections',
    description: '',
    partnerName: '',
    status: 'active' as const,
    adapterCount: 2,
    updatedAt: '2026-07-14T00:00:00.000Z',
  },
];

function client(overrides: Partial<PortabilityClient> = {}): PortabilityClient {
  return {
    listProjects: vi.fn().mockResolvedValue(projects),
    importBundle: vi.fn().mockResolvedValue({ projectId: 'project_imported' }),
    projectExportUrl: (projectId) => `http://127.0.0.1:4100/api/v1/projects/${projectId}/export`,
    supportBundleUrl: () => 'http://127.0.0.1:4100/api/v1/support-bundle',
    ...overrides,
  };
}

describe('project portability settings', () => {
  it('offers only the sanitized collection export by default and a support bundle', async () => {
    render(<PortabilitySettings client={client()} />);

    expect(await screen.findByRole('link', { name: 'Download sanitized collection' })).toHaveAttribute(
      'href',
      'http://127.0.0.1:4100/api/v1/projects/project_1/export',
    );
    expect(screen.getByRole('link', { name: 'Download support bundle' })).toHaveAttribute(
      'href',
      'http://127.0.0.1:4100/api/v1/support-bundle',
    );
    expect(screen.queryByText(/include raw values/i)).not.toBeInTheDocument();
  });

  it('imports a selected Morphism bundle through the real API client', async () => {
    const user = userEvent.setup();
    const importBundle = vi.fn().mockResolvedValue({ projectId: 'project_imported' });
    render(<PortabilitySettings client={client({ importBundle })} />);
    const file = new File(['{"format":"morphism-project"}'], 'workspace.morphism.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Morphism project bundle'), file);
    await user.click(screen.getByRole('button', { name: 'Import bundle' }));

    expect(importBundle).toHaveBeenCalledWith({ format: 'morphism-project' });
    expect(await screen.findByText(/imported into the local workspace/i)).toBeInTheDocument();
  });
});
