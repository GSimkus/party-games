# Plan: Shape Primitives for Gemini & Spatial Anchor Composition for Local AI

## Brief Brainstorm
- **Goals:**
  1. Give **Gemini 4** crisp **shape primitives** (`ellipse`/`circle`, `rect`, `triangle`/`polygon`, `arc`, `line`) that compile directly into closed `SketchStroke[]` outlines + optional centered bucket `fill` — dramatically improving visual quality while cutting token cost vs raw polyline circles.
  2. Upgrade free **Local AI** (`doodleLibrary.ts`) with **spatial anchors** (`top`/`head`, `hand`/`side`, `ride`/`base`) and preposition rules:
     - `wearing` → attach item 2 onto item 1's `top` anchor.
     - `with a` / `with an` / `holding` → attach item 2 onto item 1's `hand` anchor.
     - `riding` / `sitting on` / `driving` / `on a` / `on an` → place item 1 onto item 2's `ride` anchor.
  3. Record deferred items (CLIP local vision, custom prompts, etc.) in `docs/backlog.md`.
- **Constraints:**
  - Compile shapes cleanly into `SketchStroke[]` (`kind: 'stroke' | 'fill' | 'bg'`) so Canvas, Undo, Clear, Replay, WebP export, and PeerJS sync need zero breaking changes.
  - Normalize both `0..100` and `0..1` coordinates safely; clamp to `[0.02, 0.98]`.
- **Acceptance Criteria:**
  - `compileShapePrimitive` converts `ellipse`, `circle`, `rect`, `triangle`, `polygon`, `arc`, and `line` to valid closed/open `SketchStroke[]` plus optional `fill` action.
  - `sketchBotService.ts` prompts Gemini for `shapes`, `strokes`, `fills`, and optional `bg`, and parses them safely.
  - `buildProceduralDoodle('A whale wearing a hat')` places the hat above the whale's `top` anchor; `'A duck holding an umbrella'` places the umbrella at the duck's `hand` anchor; `'A shark riding a bicycle'` places the shark above the bicycle's `ride` anchor.
  - `npm test`, `npm run build`, and `npx cf deploy --dry-run` pass cleanly.

## Steps
1. Create `docs/backlog.md` and `docs/plan-shapes-and-anchors.md`.
2. Create `src/games/sketch/shapePrimitives.ts` and integrate into `src/services/sketchBotService.ts`.
3. Update `src/games/sketch/doodleLibrary.ts` with doodle anchors (`top`, `hand`, `ride`) and preposition detection.
4. Add unit tests in `src/games/sketch/__tests__/shapeAndAnchor.test.ts`; run `npm test`, `npm run build`, `npx cf deploy --dry-run`, commit & push.
