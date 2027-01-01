# Pre-Push Compatibility Audit (`v0.9.5` — `procedrawal-v1` Parity & Sketch Decks)

## Scope Audited
- `src/types/sketch.ts`, `src/types/network.ts`, `src/config/brand.ts`
- `src/games/sketch/SketchCanvas.tsx`, `src/games/sketch/shapePrimitives.ts`, `src/games/sketch/sketchPrompts.ts`, `src/games/sketch/sketchLogic.ts`, `src/games/sketch/SketchGame.tsx`, `src/games/sketch/traceExport.ts`
- `src/services/sketchBotService.ts`
- `src/network/NetworkContext.tsx`, `src/components/lobby/GameSetupPanel.tsx`, `src/components/lobby/LobbyView.tsx`, `src/components/modals/FeedbackModal.tsx`

## Checks Performed
1. **`fill_poly` across all Sketch & Bot paths:**
   - `shapePrimitives.ts` emits `[fill_poly, stroke]` for filled `circle`/`ellipse`/`rect`/`triangle`/`polygon`.
   - `sketchBotService.ts` (`strokes.filter(s => (s.kind || 'stroke') === 'stroke').length >= 2`) still counts the companion outline `stroke` of every compiled shape, so Gemini drawings pass the minimum-stroke gate identically while avoiding center flood-fill collisions.
   - `SketchCanvas.tsx` handles `kind === 'fill_poly'` atomically (`weight = 3`, `ctx.closePath(); ctx.fill()`), preserves `lineCap = 'round'`, `lineJoin = 'round'`, 1-point dot circles, and `strokesKey` fingerprinting.
2. **`1:1` Square Canvas layout & WebP export:**
   - `SketchCanvas` uses `w-full max-w-[520px] mx-auto aspect-square` so desktop/TV views don't overflow vertically while phones get isotropic 1:1 drawing.
   - `renderStrokesToWebP` exports square `size × size` images for Gemini Vision captioning/bluffing.
3. **Dual-surface prompts (`visual_brief`) & multi-deck selection:**
   - `getPromptMetadata(text)` falls back cleanly to raw `promptText` for any custom or non-annotated prompt.
   - `dealUniquePrompts` handles empty/undefined `allowedCategories` (defaults to all decks) and safely wraps if a deck is exhausted. `'easy'` has 24 prompts (> max 10 players), and `getDecoyBluffs('easy', ...)` draws matching Easy decoys.
   - `SET_SKETCH_MODE` and `RESET_SKETCH` preserve `allowedCategories` across Play Again.
4. **Opt-in trace capture & zero-PII safety:**
   - Defaults strictly OFF (`traceConsent: false`). Bot drawings and non-consenting humans are skipped by both client and host `CHAIN_REVEAL` hooks.
   - Host does not double-record its own drawings (`!localPlayer.isHost` guard in `SketchGame.tsx`).
   - All `localStorage` calls wrapped in `try/catch` with a 150-trace ring buffer cap.
5. **Other 5 games (`Spectrum`, `Cipher`, `Bidding War`, `Cancel-Out`, `Poison Pill`):**
   - Untouched in state machines, UI, and bot coordinators.

## Verdict
Zero regressions or bot-breaking edge cases found. Cleared to commit and push `v0.9.5`.
