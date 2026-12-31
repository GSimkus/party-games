# Cipher Bot Hang Diagnosis, Autonomous Simulation & Waiting Status Plan

## Brainstorm
### Goal
Eliminate any remaining Cipher Round 1/2+ bot hang, surface **exact per-team waiting status** in the UI so players always know who/what they're waiting on, and add a fast **headless simulation test suite** to autonomously catch state-machine deadlocks across all team compositions.

### Root Causes & Gaps Found
1. **Unrelated bot timer churn:** `useEffect` in `NetworkContext.tsx` clears and re-creates ALL bot timers whenever either team changes state (`cluesSubmitted`, `interceptSuccess`, `decryptSuccess`). With an `inFlightRef` guard per `(round, team, kind)`, each bot request fires once without racing or stalling.
2. **Opaque waiting screen:** `CipherGame.tsx` shows a generic `"Waiting for other players..."` message without saying *which team or bot* hasn't acted yet (encrypting vs. intercepting vs. decrypting).
3. **Round 1 phase label:** `SUBMIT_CLUES` in parallel mode unconditionally set `phase: 'INTERCEPTING'` even in Round 1 (should be `'DECRYPTING'` in Round 1).
4. **No automated full-game simulation:** Current unit tests cover pure helpers (`evaluateInterceptOnly`, `tallyVotes`, etc.), not multi-round state transitions across realistic player/bot lineups.

### Constraints
- Keep Round 1 parallel with no interception.
- Keep Round 2+ parallel with immediate opponent intercept → `GAME_OVER` check → own-team decrypt.
- Keep `TV Display` (`spectator_tv`) excluded from encrypting and voting.
- Keep `Human Absolute Override` and single `leadBot` per all-bot guessing team.
- Keep `npm test` fast and offline (mocked/local bot outputs in Vitest, zero paid API calls).

### Acceptance Criteria
1. `reduceCipherAction(state, action, players)` is a pure function in `src/games/cipher/cipherLogic.ts` used by both `NetworkContext.tsx` and tests.
2. `src/games/cipher/__tests__/cipherSimulation.test.ts` simulates full multi-round games for:
   - `[Human, Gemini]` vs `[Gemini, Local]` (the user's exact failing lineup!)
   - `[Spectator Display, Human, Gemini]` vs `[Gemini, Local]`
   - All-bot 4v4 games
   - 2v2 / 3v3 human teams with vote ties + retries
   - Every submission order (White-first, Black-first, simultaneous) and Game-Over short-circuit on intercept
   - Asserts every game terminates cleanly with zero deadlocks, zero TV encryptors, and zero duplicate tokens.
3. `NetworkContext.tsx` uses `inFlightRef` + explicit `try/catch` + `withBotTimeout` fallback so no bot task can ever silently drop or hang.
4. `CipherGame.tsx` Waiting panel shows live per-team progress (e.g. `WHITE: Clues sent • Decrypting (Gemini Bot)` / `BLACK: Composing clues (Gemini Bot)`).

## Steps
1. Extract `reduceCipherAction` into `src/games/cipher/cipherLogic.ts` (and fix Round 1 parallel `phase: 'DECRYPTING'`).
2. Wire `processCipherActionOnHost` in `src/network/NetworkContext.tsx` to `reduceCipherAction`, add `inFlightRef` dedupe + `try/catch` logging/fallback for bot tasks.
3. Add live per-team waiting status chips to `src/games/cipher/CipherGame.tsx`.
4. Create `src/games/cipher/__tests__/cipherSimulation.test.ts` running full multi-round simulations across all lineups.
5. Run `npm test` + `npm run build`, commit, and push to `origin/main`.
