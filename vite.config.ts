import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

const isVitest = !!process.env.VITEST;

function getAppVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));
    return String(pkg.version || '0.9.0');
  } catch {
    return '0.9.0';
  }
}

function getBuildCommit(): string {
  const envSha =
    process.env.WORKERS_CI_COMMIT_SHA ||
    process.env.CF_PAGES_COMMIT_SHA ||
    process.env.GITHUB_SHA;
  if (envSha) return envSha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
}

const APP_VERSION = getAppVersion();
const APP_COMMIT = getBuildCommit();

function emitVersionJson() {
  return {
    name: 'emit-version-json',
    generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void }) {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: APP_VERSION, commit: APP_COMMIT })
      });
    }
  };
}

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
  plugins: [react(), stripOversizedOrtWasm(), emitVersionJson(), ...(isVitest ? [] : [cloudflare()])],
  define: {
    __APP_COMMIT__: JSON.stringify(APP_COMMIT)
  },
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
