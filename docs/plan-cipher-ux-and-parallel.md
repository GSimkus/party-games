# Cipher UX, Bot Intercept Fix & Round 2+ Parallelism Plan

## Brainstorm

### Goal
Improve Cipher's encoder/decoder ergonomics, fix the bot intercept hang, clarify multi-guesser team consensus, and eliminate dead time on Round 2+ with simultaneous clue entry + opponent-first intercept flow.

### Current Behavior (Verified in Code)
1. **Non-target word hidden from encoder focus area** — `CipherGame.tsx` renders only the 3 target keywords in the `ENCRYPTING` card; the 4th unused word is only in `CipherBoard` above (hidden on mobile under the `White*`/`Black*` tab).
2. **Decrypt dropdowns show raw digits** — `CipherGame.tsx` renders `<option value={num}>{num}</option>` (`1`–`4`) for both Intercept and Decrypt, even though Decrypting players know all 4 of their team's keywords.
3. **Team consensus is currently first-write-wins (no voting):**
   - For **human teams**, the first teammate to click `Lock In` writes `decryptGuess` / `interceptGuess` and locks out the rest of the team.
   - For **mixed teams (human + bot)**, bots never submit (**Human Absolute Override**).
   - For **all-bot teams**, only one `leadBot` (preferring `gemini` → `local` → first bot) is queried and submits directly to conserve API RPM.
4. **Bot intercept hang root cause** — In `src/network/NetworkContext.tsx`, the Cipher bot coordinator `useEffect` (lines 433–555) returns `() => clearTimeout(timer)` *early* inside the intercept block. That prevents the decrypt bot timer from even registering until the intercept finishes, and any phase flip (`INTERCEPTING` ↔ `DECRYPTING`) cancels and resets in-flight timers. Also `localBotService.generateCipherInterceptGuess` has no explicit host-side timeout fallback if it stalls.
5. **Sequential turn flow** — Currently `White Encrypt → White Decrypt/Intercept → Black Encrypt → Black Decrypt/Intercept`. On Round 2+, both teams sit idle during each other's encrypting step.

### Constraints
- Keep **Round 1 interception skipped** (decrypt only), as previously requested.
- Keep **Human Absolute Override** for mixed human+bot teams and single `leadBot` queries for all-bot teams to avoid RPM spikes.
- Preserve existing `evaluateTurnOutcome` idempotency and avoid duplicate `clueHistory` entries.
- Keep tactile boardgame dossier styling (no `slate-950` / `indigo-*` / `backdrop-blur`).
- Keep TV Display (`TvDisplayStage.tsx`) and mobile folder-tab layout working cleanly.
- All unit tests (`npm test`) and production build (`npm run build`) must stay green.

### Risks
- **State-machine complexity:** Round 2+ simultaneous encrypting introduces two independent `RoundTurn` objects per round (`white` and `black`) that must not corrupt `clueHistory`, token counts, or `winner` checks.
- **Race conditions:** Both encryptors submitting simultaneously (or two bots submitting in parallel) must be read/merged atomically via `hostStateRef.current.cipher` inside `processCipherActionOnHost`.
- **Game-over short-circuit:** Checking for game over *after* the opposing team intercepts (before letting them decode their own clues) must cleanly transition to `GAME_OVER` without forcing an unnecessary decrypt step.
- **Backward compatibility / TV display:** `TvDisplayStage.tsx` reads `cipherState`; ensure it safely handles simultaneous turns and doesn't spoil either team's `secretCode` or keywords.

### Acceptance Criteria
1. **Non-target word visible to encoder:** During `ENCRYPTING`, the encoder sees the 3 target keyword clue cards **plus** a clearly labeled, non-editable callout card showing the **4th unused (non-target) keyword** right in the turn panel (on both desktop and mobile).
2. **Decrypt options show keywords:** When decrypting (`isMyTeamTurn`), the 3 dropdowns display `1 — <WORD>`, `2 — <WORD>`, `3 — <WORD>`, `4 — <WORD>` (and clearly show the selected keyword). Intercept dropdowns stay `1`–`4`.
3. **No bot intercept hang:** Both intercept and decrypt bot timers register in a shared `timers[]` array (no early `return`), guard with `preCheck`/`postCheck` against `hostStateRef.current.cipher`, and fall back to a distinct random guess if an intercept call exceeds a host timeout.
4. **Round 2+ parallelism & game-over gate:**
   - **Round 1:** Unchanged (`White` encrypts → `White` decrypts (no intercept) → `Black` encrypts → `Black` decrypts (no intercept)).
   - **Round 2+:** Both White and Black encryptors receive their secret codes and can enter clues **simultaneously**.
   - As soon as **either** team's encryptor submits (say Team A), Team B can **immediately** see Team A's 3 clues and enter their **Intercept** guess — even while Team B's encryptor is still composing clues (or right after).
   - Once an **Intercept** is submitted on Team A's clues (and evaluated):
     - Immediately check win/loss conditions (`interceptionTokens >= 2` or `miscommunicationTokens >= 2`).
     - If **Game Over**, transition directly to `GAME_OVER` and reveal winner.
     - Otherwise, Team A decrypts their own clues (or if already submitted, finalize Team A's turn), and Team B proceeds to decode their own team's clues once Team B's clues are submitted.
   - `ROUND_REVEAL` shows both turns' results clearly (or steps through Team A then Team B with a single `Next Round` button + 30s auto-advance).
5. **Consensus UX clarity:** Document & optionally display a short hint for multi-guesser teams (*"First lock-in submits for the team"* by default, or opt-in team draft/vote if the user wants it).

### Negative-Space Considerations
- Do **not** let the opponent team see the active team's `secretCode` or keywords while intercepting.
- Do **not** allow duplicate `SUBMIT_INTERCEPT_GUESS` / `SUBMIT_DECRYPT_GUESS` calls for the same turn to double-count tokens.
- Do **not** auto-submit a bot guess if any connected human teammate is on that guessing team.
- Do **not** leave dangling `setTimeout` handles when switching phases, leaving the room, or resetting the game.

---

## Step-by-Step Implementation Plan

### Step 1: Data Model & Pure State-Machine Logic (`src/types/cipher.ts`, `src/games/cipher/cipherLogic.ts`)
- Add optional `pendingTurns?: Partial<Record<TeamId, RoundTurn>>` (or `turnStates`) to `CipherGameState` for Round 2+ simultaneous encrypting/intercepting/decrypting while keeping `currentTurn` populated for backward compatibility in existing UI/display code.
- Add `team?: TeamId` (optional, defaults to `activeTeamTurn`) on `SUBMIT_CLUES`, `SUBMIT_INTERCEPT_GUESS`, and `SUBMIT_DECRYPT_GUESS` actions so the host knows which team's turn record an action targets.
- Add pure helper functions in `cipherLogic.ts`:
  - `initParallelRoundTurns(players, whiteTeam, blackTeam)`: creates fresh `RoundTurn` entries for both teams with rotated `encryptorId`s.
  - `evaluateInterceptOnly(turn, whiteState, blackState)`: checks intercept success immediately when an opponent submits on Round 2+, updates `interceptionTokens` idempotently, and checks for immediate `GAME_OVER`.
  - `evaluateDecryptOnly(turn, whiteState, blackState)`: checks decrypt success and updates `miscommunicationTokens` + deduplicated `clueHistory`, then checks for `GAME_OVER`.
- Add unit tests in `src/games/cipher/__tests__/cipherLogic.test.ts` covering:
  - Non-target keyword selection logic.
  - Simultaneous turn submission order (Team A submits first → Team B intercepts → Game Over short-circuit vs. continue to decrypt).
  - Idempotency (submitting the same intercept/decrypt twice does not double-increment tokens).

### Step 2: Fix Bot Coordinator & Wire Parallel Actions (`src/network/NetworkContext.tsx`)
- Refactor the Cipher bot coordinator `useEffect` to collect all scheduled timers in `const timers: ReturnType<typeof setTimeout>[] = []` and clean them up together (`return () => timers.forEach(clearTimeout)`). Remove the early `return` that blocked the decrypt bot timer while intercept was running.
- Add a defensive host-side timeout helper (e.g. `withTimeout(promise, 12000)`) around bot intercept/decrypt calls so a stalled local or remote model falls back cleanly instead of hanging.
- Support parallel bot scheduling in Round 2+:
  - Both bot encryptors can submit their clues simultaneously.
  - Once a team's clues exist, the opposing bot team can submit its intercept immediately.
- Update `processCipherActionOnHost` to atomically update `hostStateRef.current.cipher` for:
  - `SUBMIT_CLUES` (on Round 2+, stores clues on the submitting team's turn without clobbering the other team's encrypting state).
  - `SUBMIT_INTERCEPT_GUESS` (immediately evaluates intercept + checks for `GAME_OVER` before advancing to that team's own decrypt).
  - `SUBMIT_DECRYPT_GUESS` (evaluates decrypt + updates `clueHistory` + checks for `GAME_OVER`).
  - `NEXT_CIPHER_ROUND` (starts parallel turns for Round 2+).

### Step 3: Encoder Non-Target Word, Decrypt Keyword Options & Parallel UI (`src/games/cipher/CipherGame.tsx`)
- **Encrypting view:** Compute `unusedSlot` (the digit in `[1, 2, 3, 4]` not in `secretCode`) and render a distinct, muted **"DO NOT CLUE // NON-TARGET"** card beside/below the 3 clue cards showing `[unusedSlot] <KEYWORD>`.
- **Decrypt view:** When `isMyTeamTurn`, change the `<select>` options from `1..4` to `${num} — ${myTeamState.keywords[num]}` (with wider responsive sizing so keywords fit cleanly on mobile without clipping). Keep `1..4` for Intercept.
- **Round 2+ parallel view:**
  - If the opponent's clues have arrived and our team hasn't intercepted yet, immediately show the opponent's 3 clues and the Intercept entry form (with a small note if our own encryptor is still writing).
  - After our intercept locks in (and if the game is not over), switch seamlessly to decoding our own team's clues (or waiting if our encryptor hasn't submitted yet).
- **Consensus hint:** Add a concise 1-line note under the guess button for multi-human teams (*"First lock-in submits for your team"*).

### Step 4: Verification
1. Run `npm test` — confirm all existing + new `cipherLogic` tests pass.
2. Run `npm run build` — confirm clean TypeScript + Vite production build.
3. Verify `CipherGame` manually (or with Playwright / browser check if needed) for:
   - Encoder sees all 3 target words + the 4th non-target word.
   - Decrypt dropdown shows `1 — WORD` through `4 — WORD`.
   - All-bot / mixed-bot Round 2+ completes without hanging on intercept.
   - Team B can intercept Team A's clues immediately on Round 2+; hitting 2 intercept tokens ends the game immediately before Team B's decrypt step.
4. Commit & push to `origin/main`.

---

## Open Decision for User Confirmation
- **Multi-guesser consensus:** Do you want to **keep first-write-wins** (with a clear *"First lock-in submits for your team"* label), or add a **team vote/draft** system (e.g., show teammates' live selections and require majority or a "Force Lock-In" button)?
