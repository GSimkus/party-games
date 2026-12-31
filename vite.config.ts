import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

const isVitest = !!process.env.VITEST;

/**
 * Transformers.js loads onnxruntime-web WASM from jsDelivr at runtime, so we
 * strip the unused 27.4 MiB local copy that Vite emits (exceeds Cloudflare
 * Workers' 25 MiB per-asset limit).
 */
function stripOversizedOrtWasm() {
  return {
    name: 'strip-oversized-ort-wasm',
    generateBundle(_options: unknown, bundle: Record<string, { type: string; fileName: string }>) {
      for (const key of Object.keys(bundle)) {
        if (key.includes('ort-wasm') && key.endsWith('.wasm')) {
          delete bundle[key];
        }
      }
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), stripOversizedOrtWasm(), ...(isVitest ? [] : [cloudflare()])],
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
