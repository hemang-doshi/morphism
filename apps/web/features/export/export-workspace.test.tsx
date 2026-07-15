import '@testing-library/jest-dom/vitest';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ExportManifest, IntegrationCapabilities } from '@morphism/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExportWorkspace } from './components/export-workspace';

const manifest: ExportManifest = {
  integrationId: 'adapter_supplier_catalogue',
  contractVersion: '2.0.0',
  contractChecksum: 'sha256:contract-1234',
  language: 'typescript',
  files: [
    { path: 'src/transform.ts', checksum: 'sha256:transform-1234' },
    { path: 'src/validators.ts', checksum: 'sha256:validators-1234' },
    { path: 'package.json', checksum: 'sha256:package-1234' },
  ],
};

const capabilities: IntegrationCapabilities = {
  contracts: [],
  githubPullRequest: false,
  liveVerification: false,
  packageDownload: true,
};

const downloadedPackage = {
  blob: new Blob(['zip-content'], { type: 'application/zip' }),
  filename: 'supplier-catalogue-v2.0.0.zip',
  checksum: 'sha256:archive-1234',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Export workspace', () => {
  it('presents a TypeScript-first normalized manifest with checksums', () => {
    render(
      <ExportWorkspace
        capabilities={capabilities}
        manifest={manifest}
        onDownload={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'TypeScript package' })).toBeInTheDocument();
    expect(screen.getByText('Version 2.0.0')).toBeInTheDocument();
    expect(screen.getByText('sha256:contract-1234')).toBeInTheDocument();
    expect(screen.getByText('src/transform.ts')).toBeInTheDocument();
    expect(screen.getByText('sha256:transform-1234')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(4);
    expect(screen.getByRole('region', { name: 'Package manifest files' })).toHaveAttribute(
      'tabindex',
      '0',
    );
  });

  it('downloads the real ZIP blob and reports progress without exposing a filesystem path', async () => {
    const user = userEvent.setup();
    let finishDownload: ((value: typeof downloadedPackage) => void) | undefined;
    const onDownload = vi.fn(
      () =>
        new Promise<typeof downloadedPackage>((resolve) => {
          finishDownload = resolve;
        }),
    );
    const createObjectURL = vi.fn(() => 'blob:http://127.0.0.1/package');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    render(
      <ExportWorkspace
        capabilities={capabilities}
        manifest={manifest}
        onDownload={onDownload}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Download TypeScript package' }));
    expect(screen.getByRole('button', { name: 'Preparing package…' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Compiling the approved package');

    finishDownload?.(downloadedPackage);
    expect(
      await screen.findByText('supplier-catalogue-v2.0.0.zip is ready in your downloads.'),
    ).toHaveAttribute('role', 'status');
    expect(createObjectURL).toHaveBeenCalledWith(downloadedPackage.blob);
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:http://127.0.0.1/package');
    expect(screen.queryByText(/\/Users\//)).not.toBeInTheDocument();
  });

  it('keeps a failed download recoverable and retries the same approved package', async () => {
    const user = userEvent.setup();
    const onDownload = vi
      .fn()
      .mockRejectedValueOnce(new Error('The package compiler is temporarily unavailable.'))
      .mockResolvedValueOnce(downloadedPackage);
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:http://127.0.0.1/package'),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    render(
      <ExportWorkspace
        capabilities={capabilities}
        manifest={manifest}
        onDownload={onDownload}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Download TypeScript package' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The package compiler is temporarily unavailable.',
    );
    await user.click(screen.getByRole('button', { name: 'Try download again' }));
    expect(await screen.findByText(/ready in your downloads/i)).toBeInTheDocument();
    expect(onDownload).toHaveBeenCalledTimes(2);
  });

  it('does not render GitHub controls when no real GitHub capability exists', () => {
    render(
      <ExportWorkspace
        capabilities={capabilities}
        manifest={manifest}
        onDownload={vi.fn()}
      />,
    );

    expect(screen.getByText(/GitHub delivery is not connected/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pull request/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /pull request/i })).not.toBeInTheDocument();
  });

  it('shows honest not-ready and empty-manifest states without a dead download action', () => {
    const { rerender } = render(
      <ExportWorkspace
        capabilities={capabilities}
        manifest={null}
        notReadyReason="Approve an immutable version before exporting this Integration."
        onDownload={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Package not ready' })).toBeInTheDocument();
    expect(screen.getByText(/Approve an immutable version/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument();

    rerender(
      <ExportWorkspace
        capabilities={capabilities}
        manifest={{ ...manifest, files: [] }}
        onDownload={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Package manifest is empty' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /download/i })).not.toBeInTheDocument();
  });
});
