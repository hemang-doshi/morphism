import { QueryClient } from '@tanstack/react-query';

interface StatusError extends Error {
  status?: number;
}

export function shouldRetryQuery(failureCount: number, error: Error) {
  if (error.name === 'AbortError') return false;
  const status = (error as StatusError).status;
  if (typeof status === 'number' && status >= 400 && status < 500) return false;
  return failureCount < 2;
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetryQuery,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getBrowserQueryClient() {
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

export function getQueryClient() {
  return typeof window === 'undefined' ? makeQueryClient() : getBrowserQueryClient();
}
