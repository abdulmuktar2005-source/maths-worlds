import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// One Vite project: the launcher plus one page per game. Each game folder is
// self-contained (index.html, src/, models/).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022', // games use top-level await to load models
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        launcher: resolve(import.meta.dirname, 'index.html'),
        'turn-town': resolve(import.meta.dirname, 'turn-town/index.html'),
        'tally-park': resolve(import.meta.dirname, 'tally-park/index.html'),
      },
    },
  },
});
