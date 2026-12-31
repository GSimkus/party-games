# Plan: "Answer For Me" (Chaos Auto-Fill) Button Across All Games

## Brief Brainstorm
- **Goal:** Give human players a one-tap **`Answer for me`** button (using the existing free Chaos generators) on every active turn across **Spectrum**, **Cipher**, and **Sketch** — plus a small **Host** button on waiting screens to fill in dropped/idle players so games never stall.
- **Constraints:**
  - Zero new API calls or network traffic beyond dispatching normal game actions.
  - Reuse existing Chaos generators (`botService`, `buildChaosDoodle`, `CHAOS_CAPTIONS`, `sketchBotService.pickBotVote`) so behavior is consistent and instant.
  - Never allow invalid moves (e.g. Cipher always sends 3 distinct digits `[1..4]`; Sketch vote excludes the player's own bluff; idempotent reducers ignore double-clicks).
- **Risks & Mitigations:**
  - Double-tapping while waiting for host broadcast → existing reducers (`processCipherActionOnHost`, `applySketchAction`) already ignore duplicate submissions for the same turn/chain.
  - Blank canvas blocking Sketch drawing submit → `Answer for me` bypasses the `draftStrokes.length === 0` guard and directly submits a chaos doodle.
- **Acceptance Criteria:**
  - Every human active turn in Spectrum (`clue`, `guess`), Cipher (`encrypt`, `decrypt`, `intercept`), and Sketch (`draw`, `caption`, `bluff`, `vote`) has an accessible **`Answer for me`** button with a `Dices` icon.
  - Waiting screens give the Host a compact **`Chaos-fill waiting`** action for dropouts.
  - `npm test`, `npm run build`, and `npx cf deploy --dry-run` pass cleanly.

## Steps
1. Add `Answer for me` (and Host dropout fill) to `src/games/spectrum/SpectrumGame.tsx`.
2. Add `Answer for me` (and Host dropout fill) to `src/games/cipher/CipherGame.tsx`.
3. Add `Answer for me` (and Host dropout fill) to `src/games/sketch/SketchGame.tsx`.
4. Verify with `npm test`, `npm run build`, and `npx cf deploy --dry-run`; commit & push to `origin/main`.
