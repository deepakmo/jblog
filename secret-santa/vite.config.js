import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` so the built game works from any folder (e.g. GitHub Pages under /jblog/secret-santa/).
export default defineConfig({
  plugins: [react()],
  base: './',
  test: { environment: 'node' },
});
