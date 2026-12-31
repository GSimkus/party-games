# Brainstorm: Drawing Game (*Doodle-Lie* / *Pass the Picture*-style) for Brainwave

## 1. Canvas & Peer-to-Peer Sharing Complexity
**Verdict: Low–Medium (~1 focused sprint for a polished, phone-first MVP).**

### Canvas Architecture (~150–200 lines)
- HTML5 `<canvas>` with `devicePixelRatio` scaling for sharp strokes on Retina phones.
- Pointer events (`pointerdown`/`move`/`up`) + `touch-action: none` so finger drawing never scrolls the page.
- **Normalized coordinates (`0..1`)** so drawings render identically across phones, tablets, and TV stage.
- **Stroke-based data model** instead of raw pixels:
  ```ts
  type Stroke = { color: string; width: number; pts: [number, number][] };
  ```
  - Enables trivial **Undo**, **Clear**, **stroke-by-stroke animated replay** on reveal, and super tiny payloads.
  - Downsample points closer than `~0.006` (normalized) so frantic scribbles stay small.
- Tools: 3 pen sizes (fine/medium/thick), 6–8 curated boardgame-ink colors, Undo, Clear (optional *Doodle-Lie* no-eraser/no-undo rule toggle!).

### WebRTC Sharing (PeerJS)
- **Turn-based (*Doodle-Lie* / *Pass the Picture*):** Very simple and resilient on mobile. Each drawing is sent once on submit (or timer end):
  - **Stroke JSON:** ~3–15 KB per drawing (resolution-independent + animated replay!).
  - **WebP snapshot fallback:** `canvas.toDataURL('image/webp', 0.72)` (~8–30 KB) — handy when sending to a Vision LLM like Gemini.
- **Payload hygiene:** Send drawings once per round and avoid rebroadcasting historical drawings inside every lobby/vote tick (strip or send by `drawingId`).

## 2. How AIs Can Participate (By Role & Tier)

### A. Guessing / Bluffing on Human Drawings
| Tier | How it Works | Trade-offs |
| :--- | :--- | :--- |
| **Gemini Flash (BYOK Vision)** | Send rendered WebP (`inline_data`) and ask for either a **Pass the Picture guess** or a dead-serious **Doodle-Lie bluff caption**. | Hilariously good, low cost, zero extra bundle size; needs host API key. |
| **Local Embedding / CLIP (`Transformers.js`)** | Lazy-load `Xenova/clip-vit-base-patch32` (~87 MB q8) to score a drawing against candidate captions / prompt pool. | Free & offline, but heavier than `bge-small` (~33 MB) and cannot write free-form captions. |
| **Traditional Gamedev (Decoy Bank)** | For **Doodle-Lie bluffs**, pick a plausible decoy prompt from the same category (zero vision needed!). Players regularly fall for category-matched decoys. | **0 KB**, instant, works on every device! |
| **Chaos Bot ("Rando")** | Random absurd caption from a deadpan pool. | Instant comic relief. |

### B. AI Drawing a Prompt
| Tier | How it Works | Trade-offs |
| :--- | :--- | :--- |
| **Quick, Draw! Vector Stitching (Traditional)** | Tiny subset of human-drawn doodle stroke SVGs (~345 categories, <1 MB compressed) composited onto the canvas for compound prompts (*"shark"* + *"bicycle"*). | Zero API key, fast, stroke-animated, charmingly goofy. |
| **Gemini Flash Stroke-JSON (BYOK)** | Ask Gemini to emit 15–30 simple polylines (`{ color, width, pts }`) on a `0..100` grid. | **Comedy gold** in a bad-doodle game, ~2 KB payload, animates stroke-by-stroke, zero image-gen API cost! |
| **Chaos Bot ("Rando")** | 3–5 chaotic wiggly strokes or random stick-figure doodles. | Instant laughs, zero setup. |
| **Image Gen (Imagen / etc.)** | Full raster illustration. | Usually *too* polished for Doodle-Lie comedy, slower, higher cost. |

## 3. Recommended Game Concept & Visual Skin
- **Mode 1 (*Doodle-Lie*-style):** Draw secret prompt → everyone submits fake bluff caption → vote for the real prompt (points for fooling others + spotting the truth).
- **Mode 2 (*Pass the Picture*-style):** Alternating Draw → Caption → Draw → Caption telephone chains revealed at the end.
- **Visual identity:** **Drafting Table / Sketchpad** game box in the Lobby Hub (cream graph paper, colored-pencil palette, masking-tape corners, crisp ink borders, matches *Spectrum* & *Cipher*).
- **Bot strategy for v1:**
  - **Gemini BYOK:** Vision captioning/bluffing + stroke-JSON stick-figure drawing.
  - **Chaos / Decoy Bot:** Chaotic squiggles + category-matched decoy bluffs (0 KB, works everywhere).
  - **Optional v2:** Curated Quick, Draw! vector pack for free recognizable AI doodles.

## Open Questions Before Planning Implementation
1. **Doodle-Lie** (bluff + vote) first, **Pass the Picture** (telephone chain) first, or both sharing the same canvas?
2. **Timer / No-eraser rules:** Keep a chill casual canvas (Undo + Clear) or offer a strict *Doodle-Lie* toggle (no eraser / countdown)?
3. **AI Drawing:** Start with Gemini stroke-JSON + Chaos squiggles, or also investigate a compact Quick, Draw! stroke pack?
