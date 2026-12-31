import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'party-games',
    compatibilityDate: '2026-12-30',
    domains: ['games.cameron-simkus.ca'],
    assets: {
      notFoundHandling: 'single-page-application'
    }
  }
});
