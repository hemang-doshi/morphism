export type ProviderKind =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'mistral'
  | 'openai_compatible';

function text(form: FormData, name: string) {
  return String(form.get(name) ?? '').trim();
}

function optionalNumber(form: FormData, name: string) {
  const value = text(form, name);
  return value ? Number(value) : undefined;
}

/**
 * Advanced fields are conditionally rendered, so absent values must be omitted
 * and allowed to use the API's safe defaults rather than being coerced to zero.
 */
export function providerPayload(provider: ProviderKind, form: FormData) {
  const endpoint = text(form, 'endpoint');
  const apiKey = text(form, 'apiKey');
  const organisationId = text(form, 'organisationId');
  const projectId = text(form, 'projectId');
  const inputPricePerMillion = optionalNumber(form, 'inputPricePerMillion');
  const outputPricePerMillion = optionalNumber(form, 'outputPricePerMillion');

  return {
    provider,
    model: text(form, 'model'),
    ...(endpoint ? { endpoint } : {}),
    ...(apiKey ? { apiKey } : {}),
    ...(organisationId ? { organisationId } : {}),
    ...(projectId ? { projectId } : {}),
    ...(inputPricePerMillion === undefined ? {} : { inputPricePerMillion }),
    ...(outputPricePerMillion === undefined ? {} : { outputPricePerMillion }),
    persistSecret: form.get('persistSecret') === 'on',
    privacyAcknowledged: form.get('privacyAcknowledged') === 'on',
    customEndpointAcknowledged: form.get('customEndpointAcknowledged') === 'on',
    retentionWarning: text(form, 'retentionWarning'),
  };
}
