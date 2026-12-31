# Plan: Integrate Refined Web Audio SFX, Jazz Noir Music & Drop-In Overrides

## Brief Brainstorm
- **Goal:** Ship the exact refined SFX and 4 procedural music loops from the approved audio demo directly into **Simkus Games**, with clean mute/volume controls and zero noisy 404 console errors.
- **Constraints:**
  - Zero external audio assets required to ship (0 KB extra bundle bloat, 100% under Cloudflare 25 MiB limit).
  - Living-room multi-device rule: **music plays only when explicitly toggled ON (or on TV Display after first gesture)**; guest phones default music OFF so multiple devices don't play out of sync.
  - Keep drop-in override hooks (`CUSTOM_SFX_URLS`, `CUSTOM_MUSIC_URLS`) ready so future personal recordings can drop into `public/audio/` with a 1-line entry.
- **Acceptance Criteria:**
  - All approved SFX match the demo (`ready-up` slide-rack CHK-CLACK, `game-start` 3-2-1 race bells, `dial-tick` ratchet clack, `lock-in` steel latch, `clue-transmit` Morse `G-D-S`, `intercept` = bullseye, `miscomm`/`fooled` = two-tone buzz, `sketch-submit` = ready-up).
  - Cipher music loop is **Jazz Noir** (walking upright bass, `Dm9`/`A9` Rhodes chords, swung brushed ride).
  - Compact SFX/Music mute controls in game header and TV stage.
  - `npm test`, `npm run build`, and `npx cf deploy --dry-run` pass cleanly.

## Steps
1. Rewrite `src/utils/audioService.ts` with all refined Web Audio SFX, 4 procedural music loops, `setMusicEnabled`, `setVolume`, and optional `CUSTOM_*_URLS` override maps.
2. Wire music scene switcher + Mute/Music toggle into `src/App.tsx` and `src/components/display/TvDisplayStage.tsx`.
3. Wire SFX triggers into `LobbyView.tsx`, `CipherGame.tsx`, `SketchCanvas.tsx`, and `SketchGame.tsx`.
4. Run `npm test`, `npm run build`, `npx cf deploy --dry-run`, commit & push to `origin/main`.
