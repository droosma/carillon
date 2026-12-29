import { defineConfig } from 'vitest/config';
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1' },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  // far more than any test needs: it is there to catch one that hangs, not to notice how busy the computer is
  test: { testTimeout: 60_000, hookTimeout: 60_000 },
});
