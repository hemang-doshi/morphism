import type { ExportManifest, IntegrationCapabilities } from '@morphism/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { exportApi } from './api/export';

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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Integration export API', () => {
  it('runtime-validates a normalized manifest from the Integration façade', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(manifest), {
        headers: { 'content-type': 'application/json' },
      }));

    await expect(exportApi.manifest('adapter_supplier_catalogue')).resolves.toEqual(manifest);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/adapter_supplier_catalogue/export/manifest',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('loads delivery capabilities from the Integration façade', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(capabilities), {
        headers: { 'content-type': 'application/json' },
      }));

    await expect(exportApi.capabilities('adapter_supplier_catalogue')).resolves.toEqual(
      capabilities,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/adapter_supplier_catalogue/capabilities',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it.each([
    '/private/tmp/package.ts',
    '../outside/package.ts',
    'src\\windows-path.ts',
    'C:/private/package.ts',
  ])('rejects unsafe or non-normalized manifest path %s', async (path) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ...manifest, files: [{ ...manifest.files[0], path }] }), {
        headers: { 'content-type': 'application/json' },
      }),
    );

    await expect(exportApi.manifest('adapter_supplier_catalogue')).rejects.toThrow(
      'Package manifest contains an unsafe path.',
    );
  });

  it('posts to the download façade and returns the ZIP as a Blob', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Blob(['zip-content'], { type: 'application/zip' }), {
        headers: {
          'content-type': 'application/zip',
          'content-disposition': 'attachment; filename="supplier-catalogue-v2.0.0.zip"',
          'x-content-checksum': 'sha256:archive-1234',
        },
      }),
    );

    const result = await exportApi.download('adapter_supplier_catalogue');

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/api/v1/integrations/adapter_supplier_catalogue/export/download',
      expect.objectContaining({ credentials: 'include', method: 'POST' }),
    );
    expect(result.filename).toBe('supplier-catalogue-v2.0.0.zip');
    expect(result.blob.type).toBe('application/zip');
    expect(result.checksum).toBe('sha256:archive-1234');
  });
});
