const API_HEALTH_URL = `${process.env.MORPHISM_E2E_API_ORIGIN ?? 'http://127.0.0.1:4400'}/health`;

export default async function waitForApi() {
  const deadline = Date.now() + 60_000;
  let lastFailure = 'API did not respond.';

  while (Date.now() < deadline) {
    try {
      const response = await fetch(API_HEALTH_URL);
      if (response.ok) return;
      lastFailure = `API health returned ${response.status}.`;
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Morphism API was not ready within 60 seconds: ${lastFailure}`);
}
