# Self-Review: Unified 2-Stage Themed Lobby & Strategy Bot Persistence

**Scope:** Uncommitted changes on top of `4bcd723` (`TvDisplayStage.tsx`, `LobbyView.tsx`, `GameBoxGrid.tsx`, `GameSetupPanel.tsx`, `EditBotModal.tsx`, `games.ts`, `games.test.ts`, `brand.ts`, `network.ts`, `NetworkContext.tsx`).

**Test & Build Baseline:** `npm test` 18/18 files (120/120 tests passing), `tsc && vite build` clean.

---

## Findings

### Important
1. **`roomSettings.biddingWarAnimateFlips` is unwired in `BiddingWarGame.tsx`.**
   - `GameSetupPanel.tsx` renders an *Animate War Card Flips* checkbox that updates `roomSettings.biddingWarAnimateFlips`.
   - `BiddingWarGame.tsx:100` initializes `const [animateReveal, setAnimateReveal] = useState<boolean>(true)` and ignores `roomSettings.biddingWarAnimateFlips`.
   - **Fix:** Initialize `animateReveal` from `roomSettings.biddingWarAnimateFlips !== false` (and sync via `useEffect` if the lobby setting changes before starting).

2. **`roomSettings.pointsToWin` is unwired in Spectrum.**
   - `GameSetupPanel.tsx` exposes a *Target Pts (6 / 10 / 15)* dropdown for Spectrum.
   - `pointsToWin` only appears as the initial default (`10`) in `NetworkContext.tsx:138`; neither `spectrumLogic.ts` nor `NetworkContext.tsx` reads it when initializing/ending Spectrum.
   - **Fix:** Remove the *Target Pts* dropdown from `GameSetupPanel.tsx` (or wire `pointsToWin` into `initSpectrumGameState` and Spectrum's win check).

3. **Non-host `restoreSavedStrategyBots` differs slightly from host path.**
   - In `NetworkContext.tsx`, the host path replaces `players.filter(p => !p.isBot)` with the restored bots, while the non-host Room Leader path emits `ADD_BOT` for each saved template in a loop.
   - Low real-world impact because `GameSetupPanel.tsx` only shows `Restore Saved` when `!hasCurrentBots`, but worth noting for consistency.

### Minor
4. **`EditBotModal.tsx` palette cleanup.**
   - `BOT_AVATARS` contains a duplicate `'🎩'` (deduped at runtime via `Set`, should just remove the duplicate literal).
   - `BOT_COLORS` includes `#4f46e5` (indigo), slightly outside the warm tabletop palette — swap for `#5c3d28` or `#7ea172`.

5. **`GameSetupPanel.tsx` `onAddBot` prop typing.**
   - Uses `thinkingLevel?: undefined` instead of `thinkingLevel?: ThinkingPreference`. Safe today because `GameSetupPanel` passes `undefined`, but brittle if extended.

---

## Verified Good
- **Strategy bot isolation:** `BotType = 'strategy'` never calls `localBotService.ensureLoaded()`, never sets `botModel: 'bge-small'`, and safely degrades to Chaos fallback in every `botService.ts` / `sketchBotService.ts` / `handoffLogic.ts` branch.
- **Persistence:** Both per-personality overrides (`bw_saved_bot_profiles`) and per-game strategy bot rosters (`bw_saved_strategy_bots`) round-trip cleanly through `localStorage` and are covered by unit tests in `games.test.ts`.
- **Single source of truth:** Eliminated ~700 lines of duplicated lobby box & setup markup by sharing `GameBoxGrid.tsx` and `GameSetupPanel.tsx` between `LobbyView.tsx` and `TvDisplayStage.tsx`.
- **Display UX:** Stage 1 keeps the prominent QR + joined player strip above the 6 clickable game boxes; Stage 2 keeps a compact expandable QR button in the header for late joiners.
- **Safety:** All `localStorage` reads/writes are wrapped in `try/catch` (privacy mode / quota safe). No secrets logged.
