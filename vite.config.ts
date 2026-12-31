import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

const isVitest = !!process.env.VITEST;

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), ...(isVitest ? [] : [cloudflare()])],
  base: './', // Ensures relative assets work on GitHub Pages, Cloudflare Workers, etc.
  server: {
    port: 3000,
    host: true
  },
  test: {
    globals: true,
    environment: 'node'
  }
});
