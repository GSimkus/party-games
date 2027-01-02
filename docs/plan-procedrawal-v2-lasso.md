# Review, Pushback & Plan: `Procedrawal` v2 Handback (Lasso Fill & Parity)

## 1. Critical Review of `docs/handback-party-games-v2-parity.md`

### Adopt Now (High Value, Clean Fit)
1. **Fill Poly (Lasso) tool in `SketchCanvas.tsx` (Section 1):**
   - Add `'fill_poly'` (`Shape Fill` / `Lasso`) to `SketchTool = 'pen' | 'fill_poly' | 'fill' | 'eraser'`.
   - Drag to outline a shape → live preview (`globalAlpha = 0.35` fill + `globalAlpha = 0.9` dashed outline `[6, 4]` at `lineWidth = 2`), decimated at `0.004` with exact release point preserved, cancelled cleanly if a 2nd finger lands for pinch-zoom.
   - Commits `{ kind: 'fill_poly', color, width: 0, pts }` on `pointerup` when `pts.length >= 3`.
   - Paint Bucket (`fill`) remains right next to it in the toolbar.
2. **Additive `meta` field on `HumanTraceRecord` (Section 3):**
   - Include `meta: { source: 'human_play', complexity, detail_intent: 'standard' }` in `buildHumanTraceRecord()` (deriving `complexity` from `prompt_bucket`: `'single' | 'combo' | 'scene' | 'zany'`). Fully backwards compatible with `v0.9.6`.

### Pushbacks (Recommend Keeping Current / Deferring)
1. **Pushback A — Paint Bucket 1px Fringe Pass (Section 2):**
   - `party-games` already has a **palette-aware Euclidean distance** 1px fringe pass in `src/games/sketch/floodFill.ts`.
   - The handback's snippet uses `Math.abs(pxLum - bgLum) < 90` with **100% solid overwrite** — on our 16-color palette, Yellow (`#f2d64b`, lum 211), Peach (`#e8be9e`, lum 202), and Pink (`#e07a9a`, lum 168) strokes sit within 90 luminance of Paper Cream (`#fffdf8`, lum 252) and would get chewed 1px inward, plus 100% overwrite looks slightly more jagged than smooth blending.
   - **Recommendation:** Keep our palette-aware Euclidean pass (optionally raise the minimum blend weight from `0.35` → `0.55` for even cleaner seams around dark outlines without touching Yellow/Peach/Pink strokes).
2. **Pushback B — Separate `guesses.jsonl` / `votes.jsonl` / `ratings.jsonl` UI (Section 4):**
   - Our single `doodle-traces-*.jsonl` export already embeds `prompt`, `visual_brief`, `player_guesses` (with `was_correct`, `round_stage`, `author_kind`), `truth_votes`, and `total_votes`.
   - Don't add a separate 3-file download flow or a post-round rating popup in `party-games` — `Procedrawal` can extract `guesses.jsonl` offline from our single file with zero extra player friction.
3. **Defer — `bge-small` `last_hidden_state` & Phase 1 `web_bundle` (`0.73 MiB`) (Section 5):**
   - Hold until `Procedrawal` actually hands over `artifacts/phase1/web_bundle/` + `layout_rules.js` (or Phase 2 ONNX).

---

## 2. Brainstorm Summary (Goal, Constraints, Risks, Acceptance Criteria, Negative Space)

- **Goal:** Give players a snappy freehand **Lasso Fill (`fill_poly`)** tool alongside Pen / Bucket / Eraser and add `meta` parity to `HumanTraceRecord` exports.
- **Constraints:**
  - Pinch-zoom (`2` pointers) and scroll-wheel zoom must work seamlessly with Lasso Fill (starting a 2-finger pinch cancels any in-progress lasso cleanly without committing a stray polygon).
  - Undo (`handleUndo`) pops `fill_poly` cleanly just like strokes/fills.
  - Existing 16-color palette, 1-point dots, and bucket fill remain intact.
- **Risks & Mitigations:**
  - *Accidental single taps in Lasso mode committing empty/degenerate shapes:* Enforce `pts.length >= 3` on `pointerup` before committing.
  - *Toolbar crowding on narrow phones:* Use a crisp compact icon (`Lasso` / `Pentagon`) + short label `Shape` alongside `Pen`, `Fill`, `Erase`.
- **Negative Space:** No click-vertex polygon mode, no destructive `pxLum < 90` bucket overwrite, no multi-file `.jsonl` export UI or rating popups, no premature `bge-small` API changes.
- **Acceptance Criteria:**
  1. Toolbar offers **Pen**, **Shape (`fill_poly`)**, **Fill (`fill`)**, and **Erase**.
  2. Dragging in Shape mode renders a translucent (`0.35`) filled + dashed (`[6, 4]`) live preview and commits `{ kind: 'fill_poly', color, width: 0, pts }` iff `pts.length >= 3`.
  3. `HumanTraceRecord` emits `meta: { source: 'human_play', complexity, detail_intent: 'standard' }`.
  4. All Vitest tests + `tsc && vite build` pass cleanly.

---

## 3. Step-by-Step Plan

1. **`src/games/sketch/SketchCanvas.tsx`:**
   - Extend `SketchTool = 'pen' | 'fill_poly' | 'fill' | 'eraser'`.
   - Render live translucent dashed preview inside `redraw(extra)` when `extra?.kind === 'fill_poly'` and `isDrawingRef.current` is true (using `globalAlpha = 0.35` fill + `0.9` dashed `[6, 4]` `lineWidth = 2` stroke).
   - Handle `tool === 'fill_poly'` in `handlePointerDown` / `handlePointerMove` / `finishStroke` (decimate `0.004`, preserve release point, commit only if `pts.length >= 3`, cancel cleanly on 2-finger pinch).
   - Add the **Shape** (`fill_poly`) button to the toolbar right next to Pen & Fill.
2. **`src/games/sketch/floodFill.ts`:** *(optional minor polish)* Keep palette-aware Euclidean fringe pass; bump minimum fringe blend weight slightly (`0.35` → `0.55`) so dark-ink seams disappear cleanly while Yellow/Peach/Pink strokes stay intact.
3. **`src/games/sketch/traceExport.ts` & `src/games/sketch/__tests__/procedrawalParity.test.ts`:**
   - Add `meta: { source: 'human_play', complexity, detail_intent: 'standard' }` to `HumanTraceRecord` and assert it in unit tests.
4. **Verify:** Run `npm test` and `npm run build`, then confirm before bumping/committing/pushing.
