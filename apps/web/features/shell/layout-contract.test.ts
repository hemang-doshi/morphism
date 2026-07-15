import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(relativePath: string) {
  try {
    return readFileSync(resolve(process.cwd(), relativePath), 'utf8');
  } catch {
    return '';
  }
}

describe('application foundation layouts', () => {
  it('prepaints preferences and exposes the Geist font pair at the document root', () => {
    const source = read('app/layout.tsx');

    expect(source).toContain('createPreferenceInitScript');
    expect(source).toContain('suppressHydrationWarning');
    expect(source).toContain('Geist_Mono');
    expect(source).toContain('data-morphism-foundation');
  });

  it('mounts one shared provider boundary for product and workspace routes', () => {
    const productLayout = read('app/(product)/layout.tsx');
    const workspaceLayout = read('app/(workspace)/layout.tsx');

    expect(productLayout).toContain('<ProductProviders>');
    expect(workspaceLayout).toContain('<ProductProviders>');
    expect(workspaceLayout).toContain('<ProductShell>');
  });

  it('loads semantic token, foundation, and shell styles before legacy styles', () => {
    const source = read('app/styles.css');

    expect(source).toMatch(/@import ['"]\.\/styles\/tokens\.css['"]/);
    expect(source).toMatch(/@import ['"]\.\/styles\/foundation\.css['"]/);
    expect(source).toMatch(/@import ['"]\.\/styles\/shell\.css['"]/);
  });
});
