# Plan: Fuzzy Deduplication for Bluff Voting & Zany Prompt Expansion

## Brief Brainstorm
- **Goal:** Prevent near-duplicate captions (typos, articles, pluralization, word order) from appearing as separate options in the **Doodle-Lie** vote, and add more zany, varied-structure prompts alongside the existing simple ones.
- **Constraints:**
  - Zero new dependencies; pure deterministic TypeScript helper.
  - **Negative-space rule:** Never tell a player their bluff is "too close to the prompt" *during* `FINALE_BLUFF` — that would spoil the original prompt before voting! Instead, merge/dedupe when building vote options (`buildVoteOptions`).
  - Keep `VoteOption` backwards-compatible with existing UI and tests.
- **Acceptance Criteria:**
  - `"A shark riding a bicycle"`, `"shark riding bicycle"`, `"sharks riding a bicycel"`, and `"bicycle riding shark"` all collapse together.
  - Distinct prompts/bluffs remain separate options.
  - Truth always wins if a bluff matches it; two similar bluffs merge and record `mergedAuthorIds` so both authors can be shown/credited on reveal.
  - Prompt deck includes varied sentence structures (exclamations, first-person, questions, chaos).
  - `npm test`, `npm run build`, and `npx cf deploy --dry-run` pass cleanly.

## Steps
1. Create `src/games/sketch/fuzzyDedupe.ts` with `normalizeCaption`, `levenshteinSimilarity`, `tokenJaccardSimilarity`, and `areCaptionsTooSimilar`.
2. Update `VoteOption` in `src/types/sketch.ts` with optional `mergedAuthorIds?: string[]`.
3. Update `buildVoteOptions` and `scoreFinaleVotes` in `src/games/sketch/sketchLogic.ts` to fuzzy-dedupe bluffs against truth, against each other, and against decoys.
4. Expand `src/games/sketch/sketchPrompts.ts` with a `'zany'` batch of varied-structure prompts.
5. Add unit tests in `src/games/sketch/__tests__/fuzzyDedupe.test.ts` and `src/games/sketch/__tests__/sketchLogic.test.ts`; run `npm test`, `npm run build`, commit, and push.
