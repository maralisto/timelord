import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dataApi } from './server/dataApi.ts';

export default defineConfig({
  plugins: [react(), dataApi()],
  server: { port: 4781 },
  preview: { port: 4780 },
});
