# Plan: Free In-Browser Local Bot (`Xenova/bge-small-en-v1.5` + Dynamic Clue Bank)

## Goal
Add a **`local`** bot player running 100% in the host's browser with **zero API key** and **zero server cost**:
- Uses **`Xenova/bge-small-en-v1.5`** (`@huggingface/transformers`, q8, ~33 MB fetched once from Hugging Face and cached in browser storage).
- **Dynamic clue-giving** via a curated ~600-phrase noun-phrase bank with precomputed per-vector-scaled `int8` embeddings (~230 KB lazy-fetched from `./clue-bank/`). Works on built-in, expanded, and custom cards without hardcoding per-card clues.
- **0 KB added to initial page load:** `@huggingface/transformers` and `./clue-bank/` load **only** when the host adds a Local Bot.

## Architecture & Key Files
1. `scripts/clue-bank.json` — ~600 concrete, evocative 1–4 word noun phrases across animals, food, objects, nature, places, tech, professions, feelings/moments, and pop culture.
2. `scripts/build-clue-bank.mjs` — Offline script generating:
   - `public/clue-bank/phrases.json`
   - `public/clue-bank/bge-small-scales.f32` (`Float32Array`, per-phrase max-abs scale)
   - `public/clue-bank/bge-small-vecs.i8` (`Int8Array`, `N * 384` quantized unit vectors)
3. `src/services/localBotMath.ts` — Pure math helpers (cosine similarity, vector averaging, logistic rating `k=32`, exact 3-of-4 permutation solver, Spectrum clue picker with pole filtering, Cipher minimax clue picker with keyword/history filtering).
4. `src/services/localBotService.ts` — Browser-only lazy singleton loader (`await import('@huggingface/transformers')`), progress subscription, clue-bank fetcher/cache, timeouts, and safe fallback to Chaos Bot.
5. `src/types/network.ts` — Add `'local'` to `BotType`.
6. `src/network/NetworkContext.tsx` — Wire `'local'` into Spectrum & Cipher clue/guess coordinators, pre-warm when added, prefer `gemini` or `local` as Cipher Lead Bot.
7. `src/components/lobby/LobbyView.tsx` & `src/components/modals/AddBotModal.tsx` — Add `+ Local AI` button with live model download progress badge (`Loading XX%` / `Ready` / `Error`).
8. `src/services/__tests__/localBotMath.test.ts` — Unit tests for all pure math & clue-selection logic.

## Safety & Verification
- Never log secrets; timeouts & try/catch fallback to Chaos Bot if WASM/fetch fails.
- Preserve Cloudflare Workers Static Assets 25 MiB per-file limit (`public/clue-bank/*` is <300 KB).
- Verify `npm test`, `npm run build` (confirm lazy chunk split), `npx cf deploy --dry-run`, and print real sample Spectrum/Cipher clues from the built bank.
- Commit & push to `origin/main`.
