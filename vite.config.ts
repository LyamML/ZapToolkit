/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The Content-Security-Policy of the production Caddyfile, so `vite preview` (and the
 * Playwright tests running on it) enforce the same rules as the deployed site.
 * `upgrade-insecure-requests` is dropped: the preview is served over plain HTTP.
 */
function productionCsp(): string {
  const caddyfile = readFileSync(new URL('./Caddyfile', import.meta.url), 'utf8');
  const match = /Content-Security-Policy "([^"]+)"/.exec(caddyfile);
  if (match?.[1] === undefined) {
    throw new Error('No Content-Security-Policy found in the Caddyfile');
  }
  return match[1].replace(/;\s*upgrade-insecure-requests/, '');
}

export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: true,
  },
  preview: {
    headers: { 'Content-Security-Policy': productionCsp() },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      // D-022: the engines carry the logic shared by every tool, so they must stay covered.
      include: ['src/engines/**/*.ts'],
      exclude: ['src/engines/**/*.test.ts', 'src/engines/**/index.ts'],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 90,
        statements: 90,
      },
    },
  },
});
