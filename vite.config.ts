import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.BASE_PATH || './',
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022'
  },
  worker: {
    format: 'es'
  }
});
