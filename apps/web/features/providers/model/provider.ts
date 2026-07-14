export type ProviderKind =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'mistral'
  | 'openai_compatible';

export const providerOptions = [
  { id: 'openai', name: 'OpenAI', note: 'Structured Responses-compatible models', model: 'gpt-5-mini' },
  { id: 'anthropic', name: 'Anthropic', note: 'Claude tool and JSON analysis', model: 'claude-sonnet-4-5' },
  { id: 'gemini', name: 'Gemini', note: 'Gemini structured output models', model: 'gemini-3.5-flash' },
  { id: 'mistral', name: 'Mistral', note: 'Mistral JSON analysis models', model: 'mistral-large-latest' },
  { id: 'openai_compatible', name: 'OpenAI-compatible / self-hosted', note: 'A trusted compatible endpoint you operate', model: 'local-model' },
] as const satisfies ReadonlyArray<{ id: ProviderKind; name: string; note: string; model: string }>;

export type ProviderConfigurationPayload = {
  id?: string;
  provider: ProviderKind;
  model: string;
  apiKey: string;
  endpoint?: string;
  customEndpointAcknowledged?: boolean;
  persistSecret: boolean;
  privacyAcknowledged: true;
  retentionWarning: string;
};
