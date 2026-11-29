import { defineConfig } from 'vite';

export default defineConfig({
  // Relative assets work both at / and at a GitHub Pages project subdirectory.
  base: process.env.PEER_BASE_PATH || './',
  publicDir: false,
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true },
});
