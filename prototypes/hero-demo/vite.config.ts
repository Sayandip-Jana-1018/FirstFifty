import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '../..');

export default defineConfig({
  plugins: [react()],
  define: { __REPO_ROOT__: JSON.stringify(repoRoot.split('\\').join('/')) },
  server: {
    port: 5173,
    strictPort: true,
    // review.html loads Sayandip's references through /@fs/ from docs/; dev only, never copied into dist.
    fs: { allow: [repoRoot] },
  },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    manifest: true,
    chunkSizeWarningLimit: 1200,
    assetsInlineLimit: 0,
    sourcemap: false,
    rollupOptions: {
      // Only the story page ships; review.html is dev-only.
      input: { index: resolve(here, 'index.html') },
    },
  },
});
