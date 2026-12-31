# Plan: Fix Cipher AI Empty Clues, Clue Duplication, & Surface Round History

## 1. Context & Brainstorming

### Goal
1. Fix the major bug where AI-given clues returned empty strings (`"", "", ""`) during Cipher turns.
2. Fix the bug where clues given by the White team were duplicated in the team's clue history.
3. Surface team guesses (both Decrypt Guess and Intercept Guess) in the Cipher game history, indicating whether each was parsed / evaluated correctly or incorrectly.
4. Keep Round 1 interception active (per explicit user instruction for testing speed).
5. Maintain Human Absolute Override (human inputs take precedence, bots only submit if no humans are guessing on that team).

### Root Cause Analysis
1. **Empty Clues `"", "", ""`**:
   - Initial state for `RoundTurn.clues` is `['', '', '']`.
   - In `NetworkContext.tsx`, `SUBMIT_INTERCEPT_GUESS` and `SUBMIT_DECRYPT_GUESS` handlers in `processCipherActionOnHost` lacked phase guards (`current.phase === 'ENCRYPTING'`). If a delayed or stray guess action from a previous round/timer arrived during `ENCRYPTING`, the host transitioned the phase to `'DECRYPTING'` or `'INTERCEPTING'` while `currentTurn.clues` remained `['', '', '']`!
   - Furthermore, the Cipher bot coordinator in `NetworkContext.tsx` had an async timer with `botService` calls that could complete after a round transition, dispatching stale actions to the newly initiated turn.
   - `SUBMIT_CLUES` also lacked non-empty validation, allowing malformed empty clue arrays through.
2. **Duplicate Clues in History**:
   - In `NetworkContext.tsx`, neither `SUBMIT_INTERCEPT_GUESS` nor `SUBMIT_DECRYPT_GUESS` guarded against running evaluation when the phase was already `ROUND_REVEAL` or when `currentTurn.interceptSuccess !== undefined`.
   - When both guesses arrived in rapid succession, or if duplicate messages arrived over WebRTC, `evaluateTurnOutcome` was called twice for the same turn.
   - In `cipherLogic.ts`, `evaluateTurnOutcome` appended `turn.clues[idx]` into `clueHistory[slot]` without checking if the turn had already been evaluated, causing duplicate words in slot histories.
3. **Surfacing Guesses in History**:
   - `CipherGameState.history` already stores `RoundTurn` objects containing `secretCode`, `clues`, `decryptGuess`, `interceptGuess`, `decryptSuccess`, and `interceptSuccess`.
   - However, this history was only partially rendered as isolated clue pills under each slot in `CipherBoard.tsx`.
   - We need a dedicated, readable Transmission Log / History UI in `CipherGame.tsx` showing past rounds, the transmitted clues, the target code, teammate decryption outcome, and opponent interception outcome.

### Constraints & Risks
- **RPM limits**: Ensure at most 1 Gemini API call per team turn using the Lead Bot strategy.
- **Race conditions**: When state re-renders during a bot's 1.8s-2.3s countdown, ensure pending promises are discarded if the turn ID or round changes.
- **Fail safe**: Validate all clues before accepting `SUBMIT_CLUES`.
- **Traceability**: Save this document to disk and verify existence.

### Acceptance Criteria
- AI encryptor never transmits empty clues; host rejects empty clues.
- Host rejects guess submissions during `ENCRYPTING` or if clues are empty.
- Clue history never duplicates words from a single turn; `evaluateTurnOutcome` is idempotent.
- Round history in `CipherGame.tsx` shows:
  - Round number & transmitting team.
  - Clues given & secret code.
  - Teammate Decrypt Guess: digit code, `✅ Correct` or `❌ Miscommunication`.
  - Opponent Intercept Guess: digit code, `⚡ Intercepted!` or `🛡️ Missed`.
- Round 1 interception remains enabled.
- All unit tests pass and build succeeds cleanly.

---

## 2. Step-by-Step Implementation Plan

### Step 1: Idempotency & Phase Guards in Game Logic (`cipherLogic.ts`)
- Make `evaluateTurnOutcome` idempotent:
  - If `turn.interceptSuccess !== undefined` or `turn.decryptSuccess !== undefined`, return early without modifying token counts or re-appending clues.
  - Deduplicate clue appends in `currentTeamState.clueHistory[slot]`.

### Step 2: Strict State Machine Guards & Bot Coordinator Fix (`NetworkContext.tsx`)
- In `processCipherActionOnHost`:
  - `SUBMIT_CLUES`: Guard with `current.phase === 'ENCRYPTING'`. Validate `action.clues.length === 3` and every clue is a non-empty string (`c.trim().length > 0`).
  - `SUBMIT_INTERCEPT_GUESS`: Guard with `(current.phase === 'INTERCEPTING' || current.phase === 'DECRYPTING')`, `currentTurn.interceptGuess === undefined`, and `currentTurn.clues.every(c => c.trim().length > 0)`.
  - `SUBMIT_DECRYPT_GUESS`: Guard with `(current.phase === 'INTERCEPTING' || current.phase === 'DECRYPTING')`, `currentTurn.decryptGuess === undefined`, and `currentTurn.clues.every(c => c.trim().length > 0)`.
  - Guard `evaluateTurnOutcome` so it only executes when `current.phase !== 'ROUND_REVEAL' && current.phase !== 'GAME_OVER' && currentTurn.interceptSuccess === undefined`.
- In Cipher Bot Coordinator (`useEffect`):
  - Track active turn ID / signature (`${cipherState.roundNumber}-${cipherState.activeTeamTurn}-${cipherState.phase}`).
  - Before executing any dispatched bot action, verify that the active turn signature has not changed.
  - Fix the `useEffect` dependencies and closure variables so it doesn't drop timers or read stale keywords.

### Step 3: Surface Guesses & Outcomes in Cipher History UI (`CipherGame.tsx` & `CipherBoard.tsx`)
- In `CipherGame.tsx`:
  - Add a dedicated **"Transmission Log / Round History"** panel displaying completed turns from `cipherState.history`.
  - Display for each round:
    - Transmitting team badge (White/Black) & Round #.
    - Transmitted Clues mapped to their secret code slots.
    - Decrypt Guess: `[code] ✅ Correct` or `[code] ❌ Miscommunication`.
    - Intercept Guess: `[code] ⚡ Intercepted!` or `[code] 🛡️ Missed`.
- In `CipherBoard.tsx`:
  - Keep the slot view clean and compact, ensuring slots show the deduplicated list of clues.

### Step 4: Unit Tests & Verification
- Add unit tests in `src/games/cipher/__tests__/cipherLogic.test.ts`:
  - Test idempotency of `evaluateTurnOutcome`.
  - Test deduplication of clues in `clueHistory`.
- Run `npm test` to verify all unit tests pass.
- Run `npm run build` to verify clean compilation with 0 TypeScript errors.
