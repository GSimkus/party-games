# Brainstorm: Cipher Single Rotating Guesser + Secret Same-Team Chat

> Deferred backlog item #4 from [`docs/backlog.md`](./backlog.md). Analysis only — no code changes yet.

## 1. Goal
Replace multi-guesser majority voting in Cipher with:
1. A **single designated rotating guesser** per turn (always distinct from the encryptor when team size >= 2).
2. A **private same-team chat thread** usable during both **Interception** and **Decryption**, where teammates discuss secretly and on-team bots can post a suggested guess + short rationale (while the human guesser retains final control).

---

## 2. How It Should Work

### Thread Structure (4 Logical Channels per Round)
| Thread Key | Who Can Read/Write | What's Pinned at Top |
|---|---|---|
| `white:intercept` | All White players (including White's encryptor!) | Black's 3 clues + White's notes on Black |
| `white:decrypt` | White players **EXCEPT White's encryptor** | White's 3 clues + White's 4 keywords |
| `black:intercept` | All Black players (including Black's encryptor!) | White's 3 clues + Black's notes on White |
| `black:decrypt` | Black players **EXCEPT Black's encryptor** | Black's 3 clues + Black's 4 keywords |

- **Never** visible on `Spectator Display` during active play (TV can optionally show subtle *"White Team is deliberating..."* activity dots for tension).
- After `ROUND_REVEAL`, threads become read-only (optional: let the table view past rationales on the post-game screen for laughs).

### Transport & Privacy (Important!)
- `peerService.sendToPeer(peerId, envelope)` **already exists** in `src/network/peerService.ts`.
- Do **not** embed private chat inside the broadcast `cipherState` sent via `hostBroadcastRoomUpdate` — route `CIPHER_CHAT_MESSAGE` through the host and forward **only** to `getAllowedChatRecipients(state, players, team, kind)`.
- Host keeps a lightweight `chatStore` ref in memory so reconnecting peers receive *only* their authorized threads on re-sync.

### Bot Participation & RPM Control
- **Human guesser + on-team bots:**
  - Free **`local` bots** (`bge-small`) can post their suggestion + cosine rationale automatically (0 RPM cost).
  - Paid/quota **`gemini` bots** should post **at most 1 take per thread per round** (or be opt-in via a *"Ask Bot"* button if the team wants to conserve RPM).
  - Structured message field: `suggestedGuess?: [number, number, number]` alongside `text`, rendered as a **tap-to-fill pill** (`Use [3-4-2]`) for the designated guesser.
- **All-bot guessing team (0 humans):**
  - Don't waste RPM making bots "argue" in chat. Keep the single `leadBot` submitting directly, optionally posting its 1-line rationale into the thread archive so spectators/humans can read it after reveal.
- **Strict prompt isolation:**
  - Intercept bot prompt gets `{ oppClues, oppClueHistory }` only.
  - Decrypt bot prompt gets `{ ownClues, ownKeywords, ownClueHistory }` only — **never** the current round's `secretCode`.

### Guesser Rotation
- For `N >= 3` on a team: `encryptorIndex = r % N`, `decryptorIndex = (r + 1) % N` (guaranteed never equal).
- For `N = 2` (e.g., Human + Bot): cleanly alternates `Encryptor <-> Decryptor` every round.
- Open choice: should **Interception** also use a single rotating guesser, or keep majority vote (since no teammate is excluded on intercept)?

---

## 3. Edge Cases, Corner Cases & Risks

1. **Encryptor Leakage on Own Decrypt Thread (Critical):**
   - White's encryptor knows the true code. They **must** be allowed in `white:intercept` (guessing Black) and **strictly excluded** from `white:decrypt` (guessing White) until the decrypt is locked/evaluated.
2. **Designated Guesser Disconnects / Goes AFK:**
   - Need a fail-safe: either auto-promote the next connected eligible teammate on disconnect, offer a *"Take Over Guess"* button after a timeout, and keep Host `Chaos-fill` working.
3. **N = 1 Solo Team & N = 2 Mixed Team:**
   - `N = 1`: same player has to encrypt & decrypt (no chat partner).
   - `N = 2` (`Human + Bot`): on rounds where the Human decrypts, the Bot *is* the encryptor, so there's no decrypt chat partner — **but** on **Intercept**, the Bot encryptor *can* still post its intercept take in chat!
4. **Round 2+ Mental Context Mix-Up:**
   - Because teammates do Intercept *then* Decrypt in the same round, mixing both into one chat box would confuse *"Clue 2 means ocean!"*. Keep the two thread scopes visually distinct with the matching 3 clue slips pinned above the input.
5. **Stale Async Bot Messages:**
   - If the human guesser locks in `[3-4-2]` while a Gemini bot call is still in flight, tag every chat message with `roundNumber` and drop any bot response whose round/phase already closed.
6. **Host Handoff / Page Refresh:**
   - On page refresh, host re-sends allowed threads. On host handoff (`HOST_HANDOFF`), either clear active chat (simplest, zero cross-team leakage) or transfer the store only to the new host (knowing a player-host temporarily holds it in memory — fine for trusted friends, worth noting explicitly).
7. **Chat Payload Hygiene & Abuse:**
   - Cap message length (e.g., 200 chars), rate-limit sends (~500ms), cap stored messages per thread (~100), and validate `suggestedGuess` is 3 distinct ints in `1..4`.
8. **Early Finish & Reveal Timing:**
   - Don't wipe the chat the instant a guess locks in — keep it readable through `ROUND_REVEAL` so teammates can see the bot's take right next to the true code.
9. **Mobile Viewport Real Estate:**
   - On phones, opening the virtual keyboard crushes the keyword board. Use a collapsible bottom drawer / dedicated `Chat` folder tab with an unread badge (`Chat (1)`).
10. **In-Person vs. Remote Play:**
    - On the same couch, humans may talk aloud anyway — this feature pays off most for **remote rooms** and **playing with AI bots** (surfacing bot reasoning naturally).

---

## 4. How It Simulates

Simulation stays fast and offline in Vitest by splitting into two pure layers:

1. **Reducer & Rotation Simulation (`cipherSimulation.test.ts`):**
   - Add `decryptGuesserId` (and optionally `interceptGuesserId`) to `RoundTurn`.
   - Assert across multi-round games for `N=2`, `N=3`, `N=4`, and `[Spectator Display, Human, Gemini, Local]`:
     - `decryptGuesserId !== encryptorId` whenever team has >= 2 playable players.
     - `spectator_tv` is never encryptor or guesser.
     - Non-designated player submitting a guess is **rejected** (unless fallback triggered on disconnect).
     - Mid-round disconnect of `decryptGuesserId` promotes the next eligible player/bot and the round still completes with zero deadlocks.
     - Rotation visits every player fairly with no starvation.
2. **Thread Privacy / ACL & Message Routing Tests (`cipherChat.test.ts`):**
   - Test `getAllowedChatRecipients(state, players, team, kind)` exhaustively:
     - `white:decrypt` excludes all Black players, excludes `spectator_tv`, and excludes White's `encryptorId`.
     - `white:intercept` includes White's `encryptorId`, excludes all Black players, and excludes `spectator_tv`.
   - Verify stale bot messages (wrong `roundNumber` or already-resolved turn) are dropped.
   - Verify message validation (length cap, rate limit, `suggestedGuess` must be 3 distinct digits in `1..4`).
3. **Optional Manual Live-Bot Quality Check:**
   - Outside `npm test`, a small smoke script can hit `localBotService` (`bge-small`) or Gemini to confirm bot rationales are concise (1–2 sentences) and grounded in the actual clues.

---

## 5. Open Decisions When Ready to Build
1. **Intercept guessing:** Keep **majority vote** for Intercept, or also switch it to a **single rotating Interceptor**?
2. **Bot auto-post:** Auto-post **1 bot take** per human-guesser thread (free for `local`, capped at 1 for `gemini`), or strictly **on-demand via an "Ask Bot" button**?
3. **Post-round reveal:** Keep team chat **permanently private**, or expose it as a fun read-only log at `ROUND_REVEAL` / `GAME_OVER`?
