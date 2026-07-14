import { createHash } from 'node:crypto';

import type { AIProviderConfigRecord } from '@morphism/database';
import { contractChecksum } from '@morphism/governance';

export function providerConfigurationRevision(
  record: AIProviderConfigRecord,
  secret: string,
): string {
  return contractChecksum({
    provider: record.provider,
    model: record.model,
    endpoint: record.endpoint ?? null,
    config: record.config,
    secretFingerprint: createHash('sha256').update(secret).digest('hex'),
  });
}
