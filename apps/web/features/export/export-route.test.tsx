import '@testing-library/jest-dom/vitest';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ExportManifest, IntegrationCapabilities } from '@morphism/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/features/shared/api/client';

const exportMocks = vi.hoisted(() => ({
  capabilities: vi.fn(),
  download: vi.fn(),
  manifest: vi.fn(),
}));

vi.mock('./api/export', () => ({
  exportApi: exportMocks,
  exportQueryKeys: {
    manifest: (integrationId: string) => ['integration', integrationId, 'export-manifest'],
    capabilities: (integrationId: string) => [
      'integration',
      integrationId,
      'export-capabilities',
    ],
  },
}));

import { ExportRoute } from './components/export-route';

const manifest: ExportManifest = {
  integrationId: 'adapter_supplier_catalogue',
  contractVersion: '2.0.0',
  contractChecksum: 'sha256:contract-1234',
  language: 'typescript',
  files: [{ path: 'src/transform.ts', checksum: 'sha256:transform-1234' }],
};

const capabilities: IntegrationCapabilities = {
  contracts: [],
  githubPullRequest: false,
  liveVerification: false,
  packageDownload: true,
};

function renderRoute() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ExportRoute integrationId="adapter_supplier_catalogue" />
    </QueryClientProvider>,
  );
}

describe('Export route', () => {
  beforeEach(() => {
    exportMocks.capabilities.mockResolvedValue(capabilities);
    exportMocks.manifest.mockResolvedValue(manifest);
  });

  it('loads the manifest and capability-backed delivery workspace', async () => {
    renderRoute();

    expect(screen.getByRole('status')).toHaveTextContent('Loading approved package manifest');
    expect(await screen.findByRole('heading', { name: 'TypeScript package' })).toBeInTheDocument();
    expect(exportMocks.manifest).toHaveBeenCalledWith(
      'adapter_supplier_catalogue',
      expect.any(AbortSignal),
    );
    expect(exportMocks.capabilities).toHaveBeenCalledWith(
      'adapter_supplier_catalogue',
      expect.any(AbortSignal),
    );
  });

  it('turns a readiness conflict into an honest approval state', async () => {
    exportMocks.manifest.mockRejectedValue(
      new ApiError(
        'Approve an immutable version before exporting this Integration.',
        409,
      ),
    );

    renderRoute();

    expect(await screen.findByRole('heading', { name: 'Package not ready' })).toBeInTheDocument();
    expect(screen.getByText(/Approve an immutable version/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument();
  });
});
