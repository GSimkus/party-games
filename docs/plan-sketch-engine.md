# Implementation Plan: Unified Sketch Engine (*Pass the Picture* + *Doodle-Lie* Finale) & Gemini 4 Presets

## Approved Decisions
- **Auto-dealt prompts** from curated deck (player-submitted prompts deferred to v2).
- **Canvas tools:** 3 pen sizes, 7 boardgame-ink colors, **Eraser**, **Undo**, and **Clear**.
- **Modes on one engine:**
  - `pass_and_bluff` (default): `auto PROMPT → DRAW → CAPTION → DRAW → BLUFF → VOTE → CHAIN REVEAL`
  - `pass_the_picture`: `auto PROMPT → DRAW → CAPTION → DRAW → CHAIN REVEAL`
  - `doodle_lie`: `auto PROMPT → DRAW → BLUFF → VOTE → REVEAL`
- **Bots:**
  - **Chaos ("Rando"):** Chaotic wiggly strokes + deadpan captions/bluffs.
  - **Local AI (`bge-small`):** Keyword-matched procedural vector doodle library + category-matched decoy bluffs (0 KB extra ML download!).
  - **Gemini 4 (BYOK):** Vision WebP captioning/bluffing + stroke-JSON stick-figure doodles (`gemini-4-hydrogen` default).
- **Other AI labs:** Deferred — keep BYOK clean with Gemini 4 presets + custom model ID; OpenAI-compatible adapter can be added later if needed.

## Files
1. Update Gemini 4 presets (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-4-argon`, `gemini-3.8-flash`, `gemini-3.5-flash-lite`) in `BotSettingsModal.tsx`, `AddBotModal.tsx`, `botService.ts`, `NetworkContext.tsx`.
2. `src/types/sketch.ts` — Stroke, ChainEntry, SketchChain, SketchGameState, SketchAction, SketchMode.
3. `src/games/sketch/sketchPrompts.ts` — Curated drawable compound prompts grouped by category + decoy helper.
4. `src/games/sketch/doodleLibrary.ts` — Compact procedural vector doodles (`Stroke[]`) for free recognizable Quick, Draw!-style AI sketches (shark, cat, bicycle, rocket, pizza, ghost, house, crown, clock, volcano, tree, robot, fish, sun, car, toaster, umbrella, heart, star, smiley, etc.) with keyword/composite stitching.
5. `src/games/sketch/sketchLogic.ts` + `src/games/sketch/__tests__/sketchLogic.test.ts` — Collision-free shuffled round-robin assignment, mode step sequences, state transitions, small-room auto-decoys, Doodle-Lie scoring.
6. `src/games/sketch/SketchCanvas.tsx` — DPR-scaled HTML5 canvas with normalized `0..1` strokes, pen sizes, ink palette, Eraser, Undo, Clear, WebP export helper, and animated stroke-by-stroke replay.
7. `src/services/sketchBotService.ts` — Chaos, Local/Decoy + procedural doodle stitching, and Gemini 4 Vision + stroke-JSON drawing with timeout & safe fallback.
8. `src/types/network.ts` (`GameId = 'spectrum' | 'cipher' | 'sketch'`), `src/network/NetworkContext.tsx` (state machine + bot coordinator).
9. `src/games/sketch/SketchGame.tsx` — Graph-paper Sketchpad UI covering Prompt/Draw/Caption/Bluff/Vote/Reveal + full animated Chain Reveal timeline.
10. `src/App.tsx`, `src/components/lobby/LobbyView.tsx`, `src/components/display/TvDisplayStage.tsx` — 3rd Sketchpad game box, routing, and public TV display.

## Verification
- `npm test` (existing 56 tests + new Sketch unit tests pass).
- `npm run build` (0 TypeScript errors, lazy chunk split intact).
- `npx cf deploy --dry-run` (all assets well under 25 MiB).
- Commit & push to `origin/main` so `https://games.cameron-simkus.ca` auto-deploys.
