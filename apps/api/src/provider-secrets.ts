const sessionSecrets = new Map<string, string>();
export const setSessionProviderSecret = (configId: string, secret: string) =>
  sessionSecrets.set(configId, secret);
export const getSessionProviderSecret = (configId: string) => sessionSecrets.get(configId);
export const deleteSessionProviderSecret = (configId: string) => sessionSecrets.delete(configId);
export function environmentProviderSecret(provider: string): string | undefined {
  const names: Record<string, string> = {
    openai: 'MORPHISM_OPENAI_API_KEY',
    anthropic: 'MORPHISM_ANTHROPIC_API_KEY',
    gemini: 'MORPHISM_GEMINI_API_KEY',
    mistral: 'MORPHISM_MISTRAL_API_KEY',
    openai_compatible: 'MORPHISM_COMPATIBLE_API_KEY',
  };
  const name = names[provider];
  return name ? process.env[name] : undefined;
}
