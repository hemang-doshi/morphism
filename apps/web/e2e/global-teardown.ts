import { rm } from 'node:fs/promises';
import path from 'node:path';

export default async function removeIsolatedRuntime() {
  const runtimeHome = process.env.MORPHISM_E2E_HOME;
  if (!runtimeHome) return;

  const allowedRoot = path.resolve(__dirname, '../../..', '.morphism-e2e');
  const resolvedHome = path.resolve(runtimeHome);
  if (!resolvedHome.startsWith(`${allowedRoot}${path.sep}`)) {
    throw new Error(`Refusing to remove Playwright runtime outside ${allowedRoot}.`);
  }

  await rm(resolvedHome, { force: true, recursive: true });
}
