export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:4100/api/v1';

type ErrorPayload = {
  error?: string;
  message?: string;
  traceId?: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly traceId: string | undefined;
  readonly payload: unknown | undefined;

  constructor(message: string, status: number, traceId?: string, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.traceId = traceId;
    this.payload = payload;
  }
}

type ApiRequestOptions<T> = Omit<RequestInit, 'body'> & {
  body?: BodyInit | Record<string, unknown> | null;
  parse?: (value: unknown) => T;
};

function isBodyInit(value: unknown): value is BodyInit {
  return (
    typeof value === 'string' ||
    value instanceof Blob ||
    value instanceof FormData ||
    value instanceof URLSearchParams ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value)
  );
}

async function responsePayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return response.json();
  const text = await response.text();
  return text || undefined;
}

export async function apiRequest<T = unknown>(
  path: string,
  { body, headers, parse, ...init }: ApiRequestOptions<T> = {},
): Promise<T> {
  const serializedBody =
    body === undefined || body === null || isBodyInit(body) ? body : JSON.stringify(body);
  const requestHeaders = new Headers(headers);
  if (serializedBody && typeof serializedBody === 'string' && !requestHeaders.has('content-type')) {
    requestHeaders.set('content-type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    ...(serializedBody === undefined ? {} : { body: serializedBody }),
    credentials: 'include',
    headers: requestHeaders,
  });
  const payload = await responsePayload(response);

  if (!response.ok) {
    const errorPayload = (payload ?? {}) as ErrorPayload;
    throw new ApiError(
      errorPayload.error ?? errorPayload.message ?? `Request failed with status ${response.status}.`,
      response.status,
      errorPayload.traceId,
      payload,
    );
  }

  return parse ? parse(payload) : (payload as T);
}
