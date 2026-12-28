import { defineConfig } from 'vitest/config';
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1' },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  test: { testTimeout: 20_000, hookTimeout: 20_000 },
});
