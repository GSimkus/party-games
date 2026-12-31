# Plan: Pass the Picture Finale Fix, MS Paint Flood-Fill, Palette/BG & Richer Bot Drawings

## Brief Brainstorm
- **Goals:**
  1. Prevent players from being asked to guess/bluff a chain whose original prompt they already saw (Step 0 prompt/draw author) in **Pass the Picture**, and frame the final round as **"Guess the Original Prompt"** (only **Doodle-Lie** uses "Bluff" framing).
  2. Add an MS Paint-style **Flood Fill (Bucket)** tool, **expanded 12-color palette** (including white & pink), and **canvas background color picker**.
  3. Give **Gemini 4** more time (`24–30s` creative), allow more strokes/points (`up to 48 strokes`), and support optional `bg` + `fills` from bots. Allow **Local AI** procedural doodles to compose up to 3 matched objects.
- **Constraints:**
  - Keep `SketchStroke[]` backwards-compatible by adding optional `kind?: 'stroke' | 'fill' | 'bg'` and `fillPt?: [number, number]`.
  - Undo, Clear, Animated Replay, WebP Export, and PeerJS sync must all continue working uniformly over the single `SketchStroke[]` array.
  - Small rooms (N=2, N=3) must never deadlock if excluding Step 0 author + final artist leaves 0 guessers — auto-advance to voting with decoys cleanly.
- **Acceptance Criteria:**
  - In N=3 `scribblish_finale`, Step 0 author is excluded from writing a fake guess on their own chain (when other eligible players exist).
  - `scribblish_finale` shows `"Final Guess"` / `"Guess the Original Prompt"` copy; `drawful` keeps `"Doodle-Lie"` / `"Bluff"` copy.
  - Bucket fill works interactively on `<SketchCanvas />`, in Undo/Clear, in animated replay, and in WebP export.
  - 12 ink colors (incl. White, Pink, Yellow, Sky Blue) + 6 canvas background swatches work; Eraser uses the active background color.
  - Gemini drawing parser accepts optional `bg` and `fills`, higher stroke/point caps, and longer timeouts.
  - `npm test`, `npm run build`, and `npx cf deploy --dry-run` pass.

## Steps
1. Extend `SketchStroke` in `src/types/sketch.ts` with `kind?: 'stroke' | 'fill' | 'bg'` and `fillPt?: [number, number]`.
2. Update `getExpectedBluffers` in `src/games/sketch/sketchLogic.ts` to exclude `chain.entries[0]?.authorId` (when `stepSchedule.length > 1` and alternatives exist) and handle 0 remaining guessers safely.
3. Create `src/games/sketch/floodFill.ts` with fast tolerance-aware scanline flood fill on `ImageData`.
4. Update `src/games/sketch/SketchCanvas.tsx` with Bucket Fill tool, 12-color palette, 6 canvas background swatches, background-aware Eraser, and replay/export support for `fill` and `bg`.
5. Update `src/games/sketch/SketchGame.tsx` to reframe `scribblish_finale` as **Final Guess** (not Bluff) while keeping `drawful` as **Doodle-Lie Bluff**.
6. Update `src/services/geminiPresets.ts` (longer timeouts), `src/services/sketchBotService.ts` (`bg`, `fills`, higher stroke/point caps, richer shape guidance), and `src/games/sketch/doodleLibrary.ts` (up to 3 composed objects).
7. Add tests in `sketchLogic.test.ts` and `floodFill` sanity tests; run `npm test`, `npm run build`, `npx cf deploy --dry-run`, commit & push.
