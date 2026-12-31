# Plan: Round-Robin Clue-Giver (Encryptor) Rotation for Cipher

## 1. Context & Brainstorming

### Goal
Implement round-robin clue-giver (Encryptor) rotation within each team for Cipher (Decrypto). Every time a team's turn to transmit arrives, the Encryptor role rotates to the next teammate on that team (human or bot), rather than always defaulting to the first player.

### Constraints & Invariants
- **Independent Team Rotations**: White and Black teams maintain their own independent rotation sequences.
- **Support Variable Team Sizes**:
  - 1-player teams: Gracefully stay on the solo player (`(0 + 1) % 1 === 0`).
  - 2-player teams (e.g. Human + Bot): Alternates turns (Turn 1: Player A, Turn 2: Player B, Turn 3: Player A...).
  - 3+ player teams: Cycles through all teammates in round-robin order.
- **Resilient to Player State Changes**: If a player leaves, disconnects, or switches teams, the rotation index falls back safely to index `0` instead of crashing.
- **Teammate Guessing Invariant**: In `NetworkContext.tsx`, `activeGuessers` already filters by `p.id !== currentTurn.encryptorId`. When a bot becomes Encryptor, the human teammate automatically becomes the Decrypt Guesser and has absolute override authority to decrypt the bot's clues.
- **Traceability**: Write brainstorm and plan to disk and confirm existence before writing implementation code.

### Risks & Mitigations
- **Risk**: Team player list ordering might shift if players array reorders.
  - *Mitigation*: Sort `teamPlayers` deterministically by `id` or preserve arrival order, and find the index of `lastEncryptorId`.
- **Risk**: First turn for Black team in Round 1:
  - *Mitigation*: When Black takes its first turn at the end of Round 1, `blackTeam.lastEncryptorId` is undefined, so it starts at index `0`, records that player as `lastEncryptorId`, and then rotates on subsequent Black rounds.

### Acceptance Criteria
1. When White team takes a turn, the Encryptor is the next teammate in sequence.
2. When Black team takes a turn, the Encryptor is the next teammate in sequence.
3. Solo teams continue to function seamlessly.
4. When a bot is Encryptor, the bot generates clues and the human teammate is the Decrypt guesser.
5. All automated unit tests pass (`npm test`) and production build succeeds (`npm run build`).

---

## 2. Step-by-Step Implementation Plan

### Step 1: Add `lastEncryptorId` to `TeamCipherState` in `src/types/cipher.ts`
- Extend `TeamCipherState` with optional `lastEncryptorId?: string`.

### Step 2: Update Initializer in `src/games/cipher/cipherLogic.ts`
- In `initTeamState`, initialize `lastEncryptorId: undefined`.
- In `initCipherGameState`, set `whiteTeam.lastEncryptorId = initialEncryptor`.
- Create a helper `getNextEncryptorId(players: Player[], team: TeamId, lastEncryptorId?: string): string` that deterministically picks the next player in round-robin sequence.

### Step 3: Implement Rotation in `NEXT_CIPHER_ROUND` in `src/network/NetworkContext.tsx`
- When transitioning to `nextTeam`, call `getNextEncryptorId(hostStateRef.current.players, nextTeam, nextTeamState.lastEncryptorId)`.
- Update `nextTeamState.lastEncryptorId = nextEncryptor`.

### Step 4: Unit Testing & Verification
- Add unit tests in `src/games/cipher/__tests__/cipherLogic.test.ts` testing:
  - Multi-player team rotation across 3+ rounds.
  - Solo player team behavior.
  - Disconnected/leaving player fallback.
- Run `npm test` and `npm run build`.
