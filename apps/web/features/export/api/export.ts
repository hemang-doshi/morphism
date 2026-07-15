import {
  exportManifestSchema,
  integrationCapabilitiesSchema,
  type ExportManifest,
} from '@morphism/domain';

import { API_BASE_URL, ApiError, apiRequest } from '@/features/shared/api/client';
import { workspaceQueryKeys } from '@/features/workspace/api/workspace';

export type DownloadedPackage = {
  blob: Blob;
  filename: string;
  checksum: string | null;
};

function isNormalizedPackagePath(path: string): boolean {
  if (
    !path ||
    path.startsWith('/') ||
    path.includes('\\') ||
    path.includes('//') ||
    /^[a-zA-Z]:/.test(path)
  ) {
    return false;
  }

  return path.split('/').every((segment) => Boolean(segment) && segment !== '.' && segment !== '..');
}

function parseManifest(value: unknown): ExportManifest {
  const manifest = exportManifestSchema.parse(value);
  if (manifest.files.some((file) => !isNormalizedPackagePath(file.path))) {
    throw new Error('Package manifest contains an unsafe path.');
  }
  return manifest;
}

function filenameFromDisposition(value: string | null, integrationId: string): string {
  const encoded = value?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const basic = value?.match(/filename="?([^";]+)"?/i)?.[1];
  let filename = encoded ? decodeURIComponent(encoded) : basic;
  filename = filename?.split(/[\\/]/).at(-1)?.trim();
  if (!filename || !filename.toLowerCase().endsWith('.zip')) {
    const safeIntegrationId = integrationId.replace(/[^a-zA-Z0-9_-]+/g, '-');
    return `morphism-${safeIntegrationId}.zip`;
  }
  return filename;
}

async function errorFromResponse(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? '';
  let payload: unknown;
  try {
    payload = contentType.includes('application/json')
      ? await response.json()
      : await response.text();
  } catch {
    payload = undefined;
  }
  const record = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const message =
    (typeof record.error === 'string' && record.error) ||
    (typeof record.message === 'string' && record.message) ||
    (typeof payload === 'string' && payload) ||
    `Package download failed with status ${response.status}.`;
  return new ApiError(message, response.status, undefined, payload);
}

export const exportQueryKeys = {
  manifest: workspaceQueryKeys.exportManifest,
  capabilities: (integrationId: string) =>
    ['integration', integrationId, 'export-capabilities'] as const,
};

export const exportApi = {
  manifest: (integrationId: string, signal?: AbortSignal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/export/manifest`, {
      ...(signal ? { signal } : {}),
      parse: parseManifest,
    }),

  capabilities: (integrationId: string, signal?: AbortSignal) =>
    apiRequest(`/integrations/${encodeURIComponent(integrationId)}/capabilities`, {
      ...(signal ? { signal } : {}),
      parse: (value) => integrationCapabilitiesSchema.parse(value),
    }),

  async download(integrationId: string, signal?: AbortSignal): Promise<DownloadedPackage> {
    const response = await fetch(
      `${API_BASE_URL}/integrations/${encodeURIComponent(integrationId)}/export/download`,
      {
        method: 'POST',
        credentials: 'include',
        ...(signal ? { signal } : {}),
      },
    );

    if (!response.ok) throw await errorFromResponse(response);
    const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (mediaType !== 'application/zip') {
      throw new Error('The export service returned an invalid package format.');
    }

    return {
      blob: await response.blob(),
      filename: filenameFromDisposition(
        response.headers.get('content-disposition'),
        integrationId,
      ),
      checksum:
        response.headers.get('x-content-checksum') ??
        response.headers.get('x-package-checksum') ??
        null,
    };
  },
};
