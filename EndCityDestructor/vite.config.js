import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' so the production build in dist/ works from any static path.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5173, strictPort: false },
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
});
