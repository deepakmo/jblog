import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` so the built game works from any folder (e.g. GitHub Pages under /jblog/secret-santa/).
export default defineConfig({
  plugins: [react()],
  base: './',
  // Online rooms: forward /api to the local stand-in server (npm run dev:api).
  // On Netlify, /api is served by netlify/functions/api.mjs.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  preview: { proxy: { '/api': 'http://localhost:8787' } },
  test: { environment: 'node', include: ['src/**/*.test.js', 'server/**/*.test.js'] },
});
