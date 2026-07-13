// @vitest-environment jsdom
// @vitest-environment-options { "url": "http://localhost/" }

import { describe, expect, it } from 'vitest';

import { getBrowserQueryClient, makeQueryClient, shouldRetryQuery } from './query-client';

describe('product query client', () => {
  it('uses one browser client across renders', () => {
    expect(getBrowserQueryClient()).toBe(getBrowserQueryClient());
  });

  it('bounds query retries and never retries aborted or client-error requests', () => {
    expect(shouldRetryQuery(0, new Error('temporary'))).toBe(true);
    expect(shouldRetryQuery(2, new Error('temporary'))).toBe(false);
    expect(shouldRetryQuery(0, new DOMException('cancelled', 'AbortError'))).toBe(false);
    expect(shouldRetryQuery(0, Object.assign(new Error('not found'), { status: 404 }))).toBe(
      false,
    );
  });

  it('disables mutation retries and immediate focus refetches', () => {
    const options = makeQueryClient().getDefaultOptions();

    expect(options.mutations?.retry).toBe(false);
    expect(options.queries?.refetchOnWindowFocus).toBe(false);
    expect(options.queries?.staleTime).toBe(30_000);
  });
});
