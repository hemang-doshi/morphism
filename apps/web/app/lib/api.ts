export const API_URL = process.env.NEXT_PUBLIC_MORPHISM_API_URL ?? 'http://127.0.0.1:4100';

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !(init.body instanceof FormData) && !headers.has('content-type'))
    headers.set('content-type', 'application/json');
  const response = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: 'include' });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(body?.error?.message ?? `Request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export type Project = {
  id: string;
  name: string;
  description: string;
  partnerName: string;
  status: 'active' | 'archived';
  adapterCount: number;
  updatedAt: string;
};
export type Adapter = {
  id: string;
  projectId: string;
  name: string;
  description: string;
  activeDraftVersionId: string;
  latestPublishedVersionId: string | null;
  updatedAt: string;
};
export type Source = {
  id: string;
  filename: string;
  format: string;
  sizeBytes: number;
  rowCount: number | null;
  fieldCount: number | null;
  selectedSheet: string | null;
  retentionMode: string;
  status: 'pending' | 'ready' | 'failed';
  profile: Profile | null;
  error: { code: string; message: string } | null;
};
export type FieldProfile = {
  name: string;
  inferredType: string;
  nullCount: number;
  nullPercentage: number;
  uniqueCount: number;
  uniquePercentage: number;
  minimum?: string;
  maximum?: string;
  median?: string;
  commonValues: Array<{ value: unknown; count: number }>;
  patterns: string[];
  candidateEnum: boolean;
  candidateIdentifier: boolean;
  sensitiveKinds: string[];
  candidateSecret: boolean;
  parseFailures: number;
  likelyLocale?: string;
  likelyTimezone?: string;
  description?: string;
  neverShareable: boolean;
  maskedSamples: unknown[];
};
export type PreviewRow = { index: number; kinds: string[]; values: Record<string, unknown> };
export type Profile = {
  rowCount: number;
  fieldCount: number;
  fields: FieldProfile[];
  representativeRows: number[];
  failingRows: number[];
  outlierRows: number[];
  previewRows?: PreviewRow[];
  fingerprint: string;
};
export type TargetField = {
  path: string;
  type: 'string' | 'integer' | 'decimal' | 'boolean' | 'date' | 'timestamp' | 'object' | 'enum';
  required: boolean;
  nullable: boolean;
  enum?: Array<string | number | boolean | null>;
  default?: unknown;
  pattern?: string;
  minimum?: number;
  maximum?: number;
  description?: string;
  examples?: unknown[];
  privacy?: 'public' | 'internal' | 'personal' | 'financial' | 'restricted';
};
