import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' lets the build be served from any sub-path on GitHub Pages.
export default defineConfig({
  plugins: [react()],
  base: './',
});
