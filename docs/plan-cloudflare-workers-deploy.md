# Plan: Deploy Brainwave (`party-games`) to Cloudflare Workers via `cf` + Workers Builds

## Goal
Configure the repository with Cloudflare's official, recommended **`cf` + `cloudflare.config.ts` + `@cloudflare/vite-plugin` 2.x** setup so GitHub pushes to `main` automatically build and deploy to `https://games.cameron-simkus.ca` via Workers Builds.

## Brainstorm
- **Target:** Worker `party-games`, custom domain `games.cameron-simkus.ca` (active zone `cameron-simkus.ca`, clean slate — no existing Worker or DNS record).
- **Architecture:** Pure static React + Vite SPA served via Workers Static Assets (`notFoundHandling: "single-page-application"`). No Worker runtime entrypoint needed yet; easy to add later (e.g., `/api/gemini` proxy) without migrating hosts.
- **Compatibility risk found:** `@cloudflare/vite-plugin@2.2.3` (which works with `cf`, unlike 1.x which peers with `wrangler`) requires `vite` `^7.0.0 || ^8.0.0`. Upgrading `vite` to `^7.3.8` and `@vitejs/plugin-react` to `^4.7.0` keeps existing `vitest@3.2.7` compatible.
- **Safety:** Never commit `.cloudflare/`, `.env*`, or `.dev.vars*`. Pin `cf` in `devDependencies` so Workers Builds uses the exact tested version (`npx cf build` / `npx cf deploy --prebuilt`).
- **Observability note:** Because this deployment is static assets only (no Worker runtime code), skip `observability` logs/traces configuration unless a Worker entrypoint is added later (per Cloudflare's current guidance).
- **Acceptance criteria:**
  1. `cloudflare.config.ts` defines `party-games`, `compatibilityDate: "2026-12-30"`, `domains: ["games.cameron-simkus.ca"]`, `assets.notFoundHandling: "single-page-application"`.
  2. `.gitignore` includes `.cloudflare/`.
  3. `npm test` (all 49 tests), `npm run build`, and `npx cf deploy --dry-run` succeed cleanly.
  4. Committed under `GSimkus` (noreply email) and pushed to `origin/main`.

## Steps
1. Write and confirm this plan document (`docs/plan-cloudflare-workers-deploy.md`).
2. Upgrade `vite` (`^7.3.8`) and `@vitejs/plugin-react` (`^4.7.0`), and install `cf` (`^1.4.0`) and `@cloudflare/vite-plugin` (`^2.2.3`) as devDependencies.
3. Add `.cloudflare/` to `.gitignore`, create `cloudflare.config.ts`, and add `cloudflare()` to `vite.config.ts` (keeping `base: './'` so relative paths stay portable — wait: double-check SPA fallback with `base: './'` vs `'/'` during verification).
4. Verify `npm test`, `npm run build`, `npx cf build`, and `npx cf deploy --dry-run`.
5. Commit and push to `origin/main`, then provide exact Workers Builds dashboard connection settings.
