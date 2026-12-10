import { defineConfig } from 'vite';

/** Baut den Hauptprozess der Desktop-App (electron/main.ts) nach dist-electron/main.js. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'electron/main.ts',
    outDir: 'dist-electron',
    target: 'node24',
    minify: false,
  },
});
