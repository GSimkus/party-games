# Implementation Plan: Cipher Rotating Guesser, Secret Team Chat & Ask Bots

## Brainstorm
### Goal
Implement deferred item #4 from [`docs/backlog.md`](./backlog.md):
- Default **Rotating Designated Guesser** mode (`cipherConsensusMode: 'rotating' | 'voting'`, configurable in Lobby).
- Private **same-team chat threads** for both **Intercept** and **Decrypt** (routed strictly via `peerService.sendToPeer`, never leaked in broadcast `cipherState`).
- On-demand **"Ask Bots"** button so on-team bots post a structured guess + rationale (with tap-to-fill `Use [X-Y-Z]` pill).
- **Game-Over-only** reveal of all team chats (never between rounds on `ROUND_REVEAL`).
- Enrich Cipher bot context with **own `clueHistory`** (for decrypt) and **per-clue confidence formatting** for `gemini-decision-2`.

### Constraints & Safety
- `white:decrypt` / `black:decrypt` must **exclude** opposing team, `spectator_tv`, and that team's own `encryptorId`.
- `white:intercept` / `black:intercept` include that team's own `encryptorId` and exclude opposing team + `spectator_tv`.
- Cap chat messages (200 chars, max 100/thread, 500ms rate limit), validate `suggestedGuess` (3 distinct digits in `1..4`), drop stale async bot replies from finished rounds.
- Preserve existing `'voting'` mode behind the Lobby option.
- Never log secrets or API keys.

### Acceptance Criteria
1. Lobby shows a **Cipher Consensus** selector (`Rotating Guesser` default / `Majority Vote`).
2. In `rotating` mode, `decryptGuesserId !== encryptorId` (whenever >= 2 playable players on team) and `interceptGuesserId` rotates cleanly; non-designated human guesses are rejected unless the designated guesser disconnected.
3. Private team chat routes through `sendToPeer` only to authorized peers; `GAME_OVER` reveals archived team chats read-only.
4. **"Ask Bots"** button posts on-team bot suggestions + readable rationale (including Decisions API per-clue percentages) with a clickable `Use [X-Y-Z]` pill.
5. `generateCipherDecryptGuess` receives `ownClueHistory` so bots have full known logs.
6. All unit tests, simulation tests, ACL tests, and production build pass cleanly.

## Steps
1. Add types in `src/types/cipher.ts` and `src/types/network.ts` (`CipherConsensusMode`, `CipherChatKind`, `CipherChatMessage`, `decryptGuesserId`, `interceptGuesserId`, `CIPHER_CHAT_SEND`, `CIPHER_CHAT_MESSAGE`, `CIPHER_CHAT_REVEAL`).
2. Create `src/games/cipher/cipherChat.ts` with pure ACL (`getAllowedChatRecipients`), validation/sanitization (`sanitizeChatMessage`, `isValidSuggestedGuess`), and Decisions confidence formatting.
3. Add `getNextGuesserId` and `rotating` mode support to `src/games/cipher/cipherLogic.ts` (including disconnect fallback).
4. Upgrade `src/services/botService.ts` (`ownClueHistory` + `teamChatContext` + readable `gemini-decision-2` probability rationale).
5. Wire targeted `sendToPeer` chat store, `askBotsInCipherChat`, `GAME_OVER` reveal, and `cipherConsensusMode` into `src/network/NetworkContext.tsx`, `src/components/lobby/LobbyView.tsx`, and `src/games/cipher/CipherGame.tsx`.
6. Add `src/games/cipher/__tests__/cipherChat.test.ts` and extend `cipherSimulation.test.ts`, then run `npm test`, `npm run build`, commit, and push.
