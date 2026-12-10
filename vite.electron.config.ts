import { defineConfig } from 'vite';

/** Builds the main process of the desktop app (electron/main.ts) into dist-electron/main.js. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'electron/main.ts',
    outDir: 'dist-electron',
    target: 'node24',
    minify: false,
  },
});
