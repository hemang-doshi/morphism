import { buildApp } from './app.js';

const app = await buildApp();
const port = Number(process.env.MORPHISM_API_PORT ?? 4100);

try {
  await app.listen({ port, host: '127.0.0.1' });
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
