# Plan: Cipher Clue-Keyword Mapping, Cipher Bot Coordinator, & WebRTC Lobby Sync

## 1. Brainstorm & Problem Analysis

### Goals
1. **Cipher Clue-Keyword Direct Mapping**:
   - Provide a clear, intuitive layout in `CipherGame.tsx` for the encryptor that directly maps each digit of their secret 3-digit code (e.g., `3 - 4 - 2`) to the actual keyword (e.g., `Desert - Clock - Nest`).
   - Eliminate the need for players to cross-reference the secret numbers back and forth to the team board.
2. **Cipher Bot Hanging Fix & Multi-Bot Disagreement / Free-Tier RPM Safety**:
   - Add full bot capability to Cipher for both **Gemini Bot** and **Chaos Bot ("Rando")**:
     - Bot as Encryptor: Composes 3 associative clues matching their secret code and keywords.
     - Bot as Decryptor: Matches clues to team's 4 keywords to guess the 3-digit code.
     - Bot as Interceptor: Uses historical round clue associations to guess the opposing team's code.
   - **Multi-Bot Disagreement & RPM Protection**:
     - Gemini free tier limits RPM to 15. Having multiple bots on a team call the LLM simultaneously wastes RPM and creates uncoordinated race conditions.
     - **Solution**: Designate **ONE Lead Bot Guesser** per team per turn. Only the Lead Bot calls Gemini to produce the team's guess (exactly 1 API call per team turn).
     - **Human Absolute Override**: If there is any human guesser on the team, the human has complete authority and can lock in / override the guess at any time. The bot will only auto-lock in if there are NO human guessers on that team.
     - If another bot (like Chaos Bot "Rando") is on the team, it can provide client-side humorous dissent or comic relief at **0 API cost** (e.g. *"Rando wanted to guess 1-1-1, but Lead Bot locked in [2, 3, 4]"*).
   - Add a host-side turn coordinator for Cipher in `NetworkContext.tsx` so bots auto-play without hanging the game.
   - Implement fallbacks to Chaos Bot (random distinct digits / fun chaotic clue bank) if LLM fails, times out, or has no API key.
3. **Host Ability to Set/Swap Bot Teams in Lobby**:
   - Add `setPlayerTeam(playerId, team)` to `NetworkContext.tsx`.
   - In `LobbyView.tsx`, allow the host to click "Swap ⇄" on any bot to instantly switch between White and Black team.
4. **WebRTC Multi-Window/Browser Lobby Sync Fix**:
   - Fix PeerJS event listener race condition in `peerService.ts`:
     - Register `conn.on('data')`, `conn.on('close')`, and `conn.on('error')` immediately on incoming connections, rather than nesting inside `conn.on('open')` (which drops initial packets if the connection is already open).
     - Host sends an immediate `ROOM_UPDATE` upon peer connection open.
     - Client retries `JOIN_REQUEST` if `ROOM_UPDATE` is not received within 1.2s (up to 3 retries).
     - Client sets local player into `players` upon joining so the lobby does not render an empty room ("0 players") during connection.

---

### Constraints & Safety
- **Rule 3 (Safety)**:
  - Never log API keys or secrets in console or network envelopes.
  - Add 10-second timeouts, retries, and fallback to Chaos Bot for all bot calls.
  - Rate limiting & RPM safety: strictly 1 API call per team per turn.
  - Fail safe: if bot generation fails, fallback generates valid distinct digits `[d1, d2, d3]` from `[1, 2, 3, 4]`.
- **Rule 4 (Traceability)**:
  - Document brainstorm and plan on disk at `docs/plan-cipher-ux-bots-and-webrtc-lobby.md` and confirm it exists.
  - Maintain test coverage and zero regression across all games.

---

### Acceptance Criteria
1. **Cipher Encryptor UI**:
   - Displays a prominent summary card showing the secret code mapped to the team's keywords (e.g., `3 - Desert | 4 - Clock | 2 - Nest`).
   - Each clue input field explicitly shows the digit, the target keyword name, and placeholder `Give a clue for "<keyword>"...`.
2. **Cipher Bot Automation & RPM Safety**:
   - When a bot is encryptor, it generates and submits 3 clues after a realistic delay (1.5–2.5s).
   - When a bot is interceptor or decryptor (and no human guesser on that team is required), exactly one Lead Bot on that team generates and submits a 3-digit guess after 1.5–3s.
   - Strictly 1 API call per team turn to protect free-tier 15 RPM limit.
   - The game never hangs on bot turns.
   - Works with Gemini API (when configured) and Chaos Bot (when no API key or Chaos bot selected).
3. **Host Bot Team Management in Lobby**:
   - Host can click "Swap ⇄" next to any bot in the lobby to toggle its team between White and Black.
4. **WebRTC Lobby Connection**:
   - Two browser windows or tabs can join the same room code and both show all connected players, host badge, and role.
   - No dropped `JOIN_REQUEST` packets or empty player lists.
5. **Testing & Build**:
   - Unit tests covering `botService.generateCipherClues`, `generateCipherDecryptGuess`, and `generateCipherInterceptGuess`.
   - All tests pass (`npm test`) and build succeeds (`npm run build`).

---

## 2. Step-by-Step Implementation Plan

### Step 1: Fix PeerJS Connection & Lobby Sync in `peerService.ts` and `NetworkContext.tsx`
- In `peerService.ts`:
  - In `setupHostListeners()`, attach `conn.on('data')`, `conn.on('close')`, and `conn.on('error')` immediately inside `this.peer.on('connection', (conn) => { ... })`.
  - When connection is ready (`conn.open` or on `'open'`), record in `this.connections` and trigger host welcome sync.
  - In `joinRoom()`, add retry loop sending `JOIN_REQUEST` every 1.2s until first `ROOM_UPDATE` arrives (max 3 retries).
- In `NetworkContext.tsx`:
  - In `joinRoom()`, set `setPlayers([initialPlayer])` so player sees themselves immediately.
  - On host `onPeerConnected`, broadcast immediate `ROOM_UPDATE` with current players & settings.

### Step 2: Add Host Bot Team Swapping in `NetworkContext.tsx` and `LobbyView.tsx`
- In `NetworkContext.tsx`: Add `setPlayerTeam(playerId: string, team: TeamId)`.
- In `LobbyView.tsx`: For `isHost && p.isBot`, render "Swap ⇄" button allowing the host to toggle the bot's team between White and Black.

### Step 3: Implement Cipher Bot Services in `src/services/botService.ts`
- Add Chaos pools: `CHAOS_CIPHER_CLUES`.
- Implement `generateCipherClues(...)`:
  - Gemini prompt with secret code and keywords mapping.
  - Fallback to 3 distinct random words.
- Implement `generateCipherDecryptGuess(...)`:
  - Gemini prompt with 4 known keywords and 3 received clues.
  - Fallback to 3 distinct random digits from 1–4.
- Implement `generateCipherInterceptGuess(...)`:
  - Gemini prompt with clue history and 3 received clues.
  - Fallback to 3 distinct random digits from 1–4.

### Step 4: Implement Host Bot Coordinator for Cipher in `NetworkContext.tsx`
- Add `useEffect` listening to `isHost` and `cipherState`:
  - `ENCRYPTING`: If `currentTurn.encryptorId` is a bot, call `botService.generateCipherClues` and dispatch `SUBMIT_CLUES`.
  - `INTERCEPTING` / `DECRYPTING`:
    - Check if intercept guess is missing: If intercepting team has bots and no human players, select ONE Lead Bot to generate intercept guess and dispatch `SUBMIT_INTERCEPT_GUESS`.
    - Check if decrypt guess is missing: If active team has bots and no human teammates (or human is encryptor), select ONE Lead Bot to generate decrypt guess and dispatch `SUBMIT_DECRYPT_GUESS`.
    - Guarantees exactly 1 API call per guessing team.

### Step 5: Redesign Encryptor View in `src/games/cipher/CipherGame.tsx`
- Display the secret code mapped directly to the target keywords:
  - Header cards: Digit + Keyword name.
  - Each input row: Digit badge + Keyword name label + descriptive placeholder.

### Step 6: Unit Tests & Verification
- Add comprehensive tests in `src/services/__tests__/botService.test.ts` for Cipher bot functions.
- Run `npm test` and `npm run build`.
- Update walkthrough and task documents.
