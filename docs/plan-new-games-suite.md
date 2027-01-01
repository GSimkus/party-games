# Implementation Plan: Bidding War, Cancel-Out & Poison Pill

Approved mockups: `new-games-mockups.md`.

## Architecture
Follow the exact same pattern used for Cipher, Spectrum, and Sketch:
- Pure deterministic state-machine reducer per game (`biddingWarLogic.ts`, `cancelOutLogic.ts`, `poisonPillLogic.ts`).
- Offline headless Vitest simulation suite per game covering `spectator_tv` exclusion, ties/edge cases, and full game completion to `GAME_OVER`.
- Original, non-trademarked branding, tactile boardgame CSS (no `slate-950` / `indigo-*` / `backdrop-blur`), and procedural Web Audio loops (`bidding_war` WW2 fife/snare march, `cancel_out` upbeat pachinko parlor synth/chimes, `poison_pill` bouncy retro clinic marimba).

## Steps
1. Save plan + extend `GameId` (`'spectrum' | 'cipher' | 'sketch' | 'bidding_war' | 'cancel_out' | 'poison_pill'`), `audioService.ts` music scenes, and `src/index.css` surface classes.
2. **Bidding War:** `src/types/biddingWar.ts`, `src/games/biddingWar/biddingWarLogic.ts`, `BiddingWarGame.tsx`, `biddingWarSimulation.test.ts`.
3. **Cancel-Out:** `src/types/cancelOut.ts`, `src/games/cancelOut/cancelOutLogic.ts`, `CancelOutGame.tsx`, `cancelOutSimulation.test.ts`.
4. **Poison Pill:** `src/types/poisonPill.ts`, `src/games/poisonPill/poisonPillLogic.ts`, `PoisonPillGame.tsx`, `poisonPillSimulation.test.ts`.
5. Wire all 3 games into `NetworkContext.tsx` (state, actions, bot coordinators, 30s auto-advance on reveals), `LobbyView.tsx` (3 new game cards!), `TvDisplayStage.tsx`, and `App.tsx`.
6. Run `npm test` + `npm run build`, commit, and push to `origin/main`.
