import { randomUUID } from 'node:crypto';

type ConfirmationOperation = 'intent' | 'rule';

type ConfirmationBinding = {
  actorId: string;
  integrationId: string;
  providerConfigId: string;
  providerRevision: string;
  operation: ConfirmationOperation;
  requestFingerprint: string;
};

type StoredConfirmation = ConfirmationBinding & { expiresAt: number };

export class IntegrationConfirmationStore {
  readonly #confirmations = new Map<string, StoredConfirmation>();
  readonly #now: () => number;
  readonly #ttlMs: number;

  constructor(options: { now?: () => number; ttlMs?: number } = {}) {
    this.#now = options.now ?? Date.now;
    this.#ttlMs = options.ttlMs ?? 120_000;
  }

  issue(binding: ConfirmationBinding): { token: string; expiresAt: string } {
    this.#removeExpired();
    const token = `icf_${randomUUID().replaceAll('-', '')}`;
    const expiresAt = this.#now() + this.#ttlMs;
    this.#confirmations.set(token, { ...binding, expiresAt });
    return { token, expiresAt: new Date(expiresAt).toISOString() };
  }

  consume(
    token: string,
    binding: ConfirmationBinding,
  ): { kind: 'confirmed' | 'missing' | 'expired' | 'mismatch' } {
    const stored = this.#confirmations.get(token);
    if (!stored) return { kind: 'missing' };
    if (stored.expiresAt < this.#now()) {
      this.#confirmations.delete(token);
      return { kind: 'expired' };
    }
    if (
      stored.actorId !== binding.actorId ||
      stored.integrationId !== binding.integrationId ||
      stored.providerConfigId !== binding.providerConfigId ||
      stored.providerRevision !== binding.providerRevision ||
      stored.operation !== binding.operation ||
      stored.requestFingerprint !== binding.requestFingerprint
    )
      return { kind: 'mismatch' };
    this.#confirmations.delete(token);
    return { kind: 'confirmed' };
  }

  #removeExpired() {
    const now = this.#now();
    for (const [token, confirmation] of this.#confirmations) {
      if (confirmation.expiresAt < now) this.#confirmations.delete(token);
    }
  }
}
