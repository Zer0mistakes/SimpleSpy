import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['electron/main.ts', 'electron/preload.ts'],
  format: ['cjs'],
  outDir: 'dist-electron',
  clean: true,
  sourcemap: true,
  external: ['electron', 'sql.js', 'playwright-core'],
  platform: 'node',
  target: 'node20',
});
