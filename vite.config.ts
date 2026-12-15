/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { TIME_FACTOR } from './src/test-timing';

const caddyfile = readFileSync(new URL('./Caddyfile', import.meta.url), 'utf8');

/** A header of the production Caddyfile. */
function productionHeader(name: string): string {
  const match = new RegExp(`${name} "([^"]+)"`).exec(caddyfile);
  if (match?.[1] === undefined) {
    throw new Error(`No ${name} found in the Caddyfile`);
  }
  return match[1];
}

/**
 * The Content-Security-Policy and Permissions-Policy of the production Caddyfile, so
 * `vite preview` (and the Playwright tests running on it) enforce the same rules as the
 * deployed site. `upgrade-insecure-requests` is dropped: the preview is served over plain HTTP.
 */
function productionHeaders(): Record<string, string> {
  return {
    'Content-Security-Policy': productionHeader('Content-Security-Policy').replace(
      /;\s*upgrade-insecure-requests/,
      '',
    ),
    'Permissions-Policy': productionHeader('Permissions-Policy'),
  };
}

export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: true,
  },
  // The image worker loads its WebAssembly encoders with `import()`: split chunks need ES workers.
  worker: {
    format: 'es',
  },
  // jSquash finds its `.wasm` next to its own files: pre-bundling would move them (D-050).
  optimizeDeps: {
    exclude: ['@jsquash/avif', '@jsquash/webp'],
  },
  preview: {
    headers: productionHeaders(),
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    // 5 s per test, times the margin of the timed tests (src/test-timing.ts): the whole suite
    // in parallel, or a modest machine, takes up to twice as long for the same code.
    testTimeout: 5_000 * TIME_FACTOR,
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
