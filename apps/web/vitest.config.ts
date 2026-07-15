import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Keep tests independent from Next's Tailwind PostCSS loader while preserving CSS-module names.
  css: { postcss: { plugins: [] } },
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://127.0.0.1:3000' } },
    globals: true,
    setupFiles: ['./test/setup.ts'],
    include: ['app/**/*.test.{ts,tsx}', 'components/**/*.test.{ts,tsx}', 'features/**/*.test.{ts,tsx}'],
    css: true,
    restoreMocks: true,
    clearMocks: true,
    unstubGlobals: true,
  },
  resolve: {
    alias: {
      '@': import.meta.dirname,
    },
  },
});
