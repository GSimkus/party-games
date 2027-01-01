# Review, Pushback & Plan: `Procedrawal` Parity Backport (`docs/handback-party-games-parity.md`)

## 1. Critical Audit Against Current `party-games` Codebase

### Already Implemented (Zero Work Needed)
- **Round line caps & joins (`1.2.2`):** Already set in `SketchCanvas.tsx:107-108` (`ctx.lineCap = 'round'; ctx.lineJoin = 'round'`).
- **1-point dot rendering (`1.2.3`):** Already draws a filled circle via `ctx.arc(...)` when `available === 1` (`SketchCanvas.tsx:115-120`).
- **Brush widths (`1.2.4`):** Already exact (`0.008`, `0.016`, `0.03`).
- **16-color palette + `#fffdf8` Paper Cream (`1.2.5`):** Exact 16-for-16 match in order and hex values.
- **Undo resolution, `[0, 1]` clamping, 4-decimal rounding (`2.3.1`, `2.3.2`, `2.3.4`):** Already handled by `handleUndo` + `getNormalizedPoint`.
- **Phase 2 `bge-small` `last_hidden_state` (`1.4`):** Explicitly deferred ("no change required now") — agree, do not add prematurely.

---

## 2. Clear Wins to Adopt Now

1. **Add `'fill_poly'` to `SketchStroke` & `SketchCanvas.tsx` (`1.1`, `1.2.1`):**
   - Clean, additive, ~12 lines in `renderStrokes` (renders as one atomic polygon in `replay` mode with weight `3`, never leaks).
   - **Bonus immediate payoff for `party-games`:** Update `src/games/sketch/shapePrimitives.ts` so Gemini's filled `circle`/`ellipse`/`rect`/`triangle`/`polygon` shapes emit `{ kind: 'fill_poly', ... }` **before** the stroke outline instead of a fragile flood-fill at `[cx, cy]`. This eliminates Gemini's hollow-ring / center-collision bug *and* speeds up canvas redraws!
2. **Pointer decimation & endpoint preservation (`2.3.3`):**
   - Lower `MIN_POINT_DIST` from `0.006` → `0.004` in `SketchCanvas.tsx`.
   - On `finishStroke(e)`, explicitly append the final pointer-up coordinate if distinct from the last point so sharp corners and quick flicks don't get clipped.
3. **Golden Parity Fixture Tests (`4`):**
   - Add unit tests verifying both `square` and `fit_4_3` golden fixtures parse cleanly and render via `SketchStroke[]` without errors, plus test `shapePrimitives` emitting `fill_poly` before `stroke`.

---

## 3. Pushbacks & Scope Decisions (Need Your Call Before Coding)

### Pushback A — Canvas Aspect Ratio (`4:3` vs `1:1` Square, Section 1.3)
- **Recommendation:** Adopt **`1:1` square (`aspect-square`)** — it matches Quick, Draw! & SigLIP 2 with zero letterboxing, makes circles isotropic, and fits portrait phones better.
- **Refactoring caution:** A full-width `1:1` canvas is 33% taller than `4:3`, which will push the drawing toolbar / Submit button off-screen on laptops and 16:9 TVs unless we cap its container width (e.g., `max-w-[520px] mx-auto` in `SketchGame` and `max-w-[540px]` on `TvDisplayStage`). Also `renderStrokesToWebP` changes from `height = Math.round(size * 0.75)` to `height = size`.
- **Alternative:** Keep `4:3` and add a `fit11To43(strokes)` helper for `Procedrawal` bot outputs later.

### Pushback B — Telemetry Upload Backend vs. Zero-Infra `.jsonl` Export (Section 2.1–2.4)
- **Pushback:** Section 2.4 mentions *"Upload asynchronously with request timeout, bounded retry, and idempotency"*, which implies a backend ingestion server + storage bucket + abuse/rate-limiting + moderation pipeline. Right now `party-games` is **100% static Workers Assets with zero backend infra**.
- **Recommendation (Option 1 — Zero-Infra Local Export):**
  - Implement the exact `HumanTraceRecord` (`schema_version: '1.0'`, `palette_version: 'v1-16color'`, client UUIDv4, zero PII, `flags.has_eraser`, `flags.has_flood_fill`, `eval_signals`: `guess_correct`, `player_guesses`, `draw_duration_ms`, `stroke_count`).
  - Gate behind an **explicit opt-in toggle** (default OFF) in lobby/settings.
  - Store opted-in traces locally in `localStorage`/IndexedDB (capped, fail-safe) and provide a 1-click **"Export Traces (.jsonl)"** download button (plus "Clear Local Traces") so you/friends can hand `.jsonl` files straight into `Procedrawal` with **zero server/moderation/spam risk**.
- **Alternative (Option 2 — Cloudflare R2 Ingestion Worker):** Provision a Worker POST endpoint + R2 bucket in Cloudflare. Only worth doing if you want passive collection from strangers online (and accept moderation/rate-limit maintenance).
- **Also push back on `PreferenceVoteRecord` UI (`2.2`):** Do **not** build an explicit A/B voting UI into `party-games` yet — implicit `eval_signals` from real rounds already give high-signal labels without disrupting party gameflow. Keep the TypeScript interface ready if desired, skip UI for now.

---

## 4. Brainstorm Summary (Goal, Constraints, Risks, Acceptance Criteria, Negative Space)

- **Goal:** Bring `party-games`'s sketch renderer, shape compiler, and optional local trace exporter into exact `procedrawal-v1` parity without regressing human drawing UX or adding unnecessary backend infrastructure.
- **Constraints:**
  - Human pen, eraser, flood-fill, undo, and pinch/wheel zoom remain untouched in UX.
  - Zero PII ever enters `HumanTraceRecord` (no player names, PeerJS IDs, room codes, or timestamps).
  - Opt-in telemetry defaults strictly OFF and fails safe (never blocks or crashes gameplay).
  - All 120+ existing Vitest tests and Vite production build must stay green.
- **Risks & Mitigations:**
  - *Tall `1:1` canvas overflowing laptop/TV screens:* Constrain canvas wrapper with responsive `max-w` / `max-h` so toolbar + submit button remain above the fold.
  - *Flood-fill or eraser strokes breaking `fill_poly` rendering:* `fill_poly` sits strictly inside its own `kind === 'fill_poly'` branch; human `fill` and `isEraser` branches remain intact.
  - *`localStorage` quota exhaustion from saved traces:* Cap stored trace count (e.g., max 50–100 drawings, FIFO eviction) and wrap all storage writes in `try/catch`.
- **Negative Space (Explicitly Out of Scope):**
  - No server-side upload endpoint / R2 bucket unless explicitly requested.
  - No explicit A/B `PreferenceVoteRecord` voting UI in-game.
  - No `bge-small` `last_hidden_state` hook yet (deferred until Phase 2).
  - No offline RDP simplification or eraser geometric clipping inside `party-games` (belongs in `Procedrawal`).
- **Acceptance Criteria:**
  1. `SketchStroke` supports `'fill_poly'`, `SketchCanvas` renders it cleanly, and `shapePrimitives.ts` emits `fill_poly` before `stroke` for filled shapes.
  2. `MIN_POINT_DIST = 0.004` and final release point is preserved on stroke end.
  3. Canvas aspect ratio matches your chosen mode (`1:1` square with capped height, OR `4:3` with `fit11To43` helper).
  4. If local `.jsonl` capture is approved: opt-in toggle defaults OFF, captures exact `HumanTraceRecord` v1 with zero PII, supports 1-click `.jsonl` download & clear, and never interferes with gameplay.
  5. Golden parity fixture tests + full `npm test` + `npm run build` pass cleanly.

---

## 5. Step-by-Step Implementation Plan (Pending Your Confirmation on Pushbacks A & B)

1. **Types & Renderer (`src/types/sketch.ts`, `src/games/sketch/SketchCanvas.tsx`, `src/games/sketch/shapePrimitives.ts`):**
   - Add `'fill_poly'` to `SketchStroke['kind']`.
   - Add `fill_poly` branch + weight in `SketchCanvas.tsx`; lower `MIN_POINT_DIST` to `0.004`; append final release point in `finishStroke`.
   - Upgrade `compileShapePrimitive` (`circle`/`ellipse`/`rect`/`triangle`/`polygon`) to emit `fill_poly` before `stroke` (fixing Gemini's hollow-ring center-collision bug!).
   - Apply chosen aspect mode (`1:1` square with responsive `max-w` cap in `SketchGame.tsx` & `TvDisplayStage.tsx`, OR keep `4:3` + add `fit11To43` utility).
2. **Optional Opt-In Local JSONL Trace Exporter (`src/games/sketch/traceExport.ts` + UI toggle):** *(if Option 1 approved)*
   - Pure builder `buildHumanTraceRecord(...)` producing exact `HumanTraceRecord` v1 (UUIDv4, zero PII, `flags`, `eval_signals`).
   - Safe capped `localStorage` ring buffer + `exportTracesAsJsonl()` download helper + opt-in toggle & Export/Clear buttons in `FeedbackModal` or Sketch setup.
   - Hook recording on `SUBMIT_DRAWING` (track draw duration ms) and enrich `eval_signals` (`guess_correct`, `player_guesses`) on `FINALE_REVEAL` / `CHAIN_REVEAL`.
3. **Tests & Verification:**
   - Add `src/games/sketch/__tests__/procedrawalParity.test.ts` testing the golden fixtures from Section 4, `fill_poly` output from `shapePrimitives.ts`, and PII-free `HumanTraceRecord` serialization.
   - Run `npm test` and `npm run build` (`tsc && vite build`).
