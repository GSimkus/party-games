# Plan: Reconnect Resilience, Host Promotion Dedupe, Kick Controls, Last-Minute Chaos Fill & Multitouch Escape

**Date:** 2027-01-01  
**Target Version:** `v0.9.8`  
**Status:** Draft — awaiting user approval before code edits

---

## 1. Brainstorm

### Goal
Eliminate player duplication and session desync across mobile browsers (especially DuckDuckGo, app-switching, and TV-display host promotion), add host/controller player kick controls, make Chaos answers strictly a last-minute fallback instead of proactive, and make `SketchCanvas` immune to getting stuck in multitouch/pinch mode.

### Confirmed Root Causes (from Code Audit)
1. **Duplicate players on refresh, app-switch, and DuckDuckGo desync:**
   - `src/network/peerService.ts` calls `new Peer(...)` with no persistent device identity, assigning a new random PeerJS `id` on every join/reload/reconnect.
   - `src/network/NetworkContext.tsx` (`JOIN_REQUEST`) matches existing seats strictly by `p.id === player.id`, so any new PeerJS `id` appends a duplicate player.
   - `peerService.heartbeatInterval` is declared (`peerService.ts:38`) but never implemented; there is no DataChannel ping/pong keepalive, no `peer.on('disconnected')` signaling recovery, and no `visibilitychange` / `online` auto-rejoin on mobile app-switch.
   - Privacy browsers like DuckDuckGo aggressively suspend background sockets/WebRTC and can clear or isolate storage on tab eviction, causing frequent silent desyncs followed by manual reload → duplicate seat.
2. **Display promoting a player to controller (`passHostTo`) duplicates everyone else + no kick UI:**
   - In `NetworkContext.tsx` (`executeHostFailover`), the promoted host retains `snapshotPlayers` with every other player's *old* PeerJS `id`. When surviving clients + the demoted Display rejoin 1.2–1.5s later with brand-new PeerJS IDs, `JOIN_REQUEST` fails to match their old IDs and duplicates every single person in the room.
   - `HOST_HANDOFF` / `executeHostFailover` also omit `biddingWarState`, `cancelOutState`, and `poisonPillState`, do not remap the promoted host's own `oldId -> newHostPeerId` inside active game states, and do not retry `promoteToHost` if PeerJS briefly reports `unavailable-id` during old-host teardown.
   - `{ type: 'KICK'; reason: string }` exists in `src/types/network.ts` but has no handler in `NetworkContext.tsx` and no kick button in `GameSetupPanel.tsx` / `TvDisplayStage.tsx`.
3. **Chaos answers entered proactively instead of last-minute fill:**
   - **Orphaned bot downgrade:** `PLAYER_DISCONNECTED` and `executeHostFailover` immediately run `downgradeOrphanedBots`, converting Gemini bots to `botType: 'chaos'` on brief 2–5s mobile blips or Display→controller handoff.
   - **Immediate bot timers:** Chaos bots (`botType === 'chaos'`) fire within `700ms–1500ms` of phase start across Sketch, Spectrum, and Cancel-Out while humans are still reading/drawing/typing.
   - **Unprotected `Chaos-fill waiting` & `Answer for me` buttons:** `Chaos-fill waiting` appears at `t = 0s` on every waiting screen and immediately fills *all* remaining players—including active, connected humans still composing—with zero grace window or confirmation. `Answer for me` sits directly above/beside Submit on phones, making accidental taps easy.
4. **`SketchCanvas` permanently trapped in multitouch mode:**
   - `activePointersRef` (`SketchCanvas.tsx`) tracks `pointerId` entries without timestamps and only clears them on canvas-scoped `onPointerUp` / `onPointerCancel`.
   - Missing cleanup on `onLostPointerCapture`, `window` `pointerup`/`pointercancel`/`blur`, `document` `visibilitychange`, and early return in `tool === 'fill'` (before `setPointerCapture`).
   - Once 1 zombie `pointerId` leaks into `activePointersRef`, every single-finger touch sees `size === 2` (permanent pinch mode); once 2 leak, `size > 2` returns early and deadlocks drawing completely.

### Constraints
- Pure client-side P2P architecture (PeerJS over WebRTC, Cloudflare Workers static hosting — no backend server).
- Must preserve zero-PII guarantees in `traceExport.ts` (`clientId` must NEVER be exported in `HumanTraceRecord`).
- Must keep all 6 games (`spectrum`, `cipher`, `sketch`, `bidding_war`, `cancel_out`, `poison_pill`) and existing 125 unit tests green.
- Must remain safe on privacy browsers where `localStorage` may throw or reset (DuckDuckGo / iOS Private).

### Risks & Mitigations
- **Mid-game Peer ID change breaking active turn ownership:** When a reconnecting client gets a new PeerJS `id`, their old `id` is referenced inside active game states (`chains`, `playerOrder`, `guesses`, `stacks`, `playerStates`, `submittedHints`, `scores`, `bot.ownerId`).
  - *Mitigation:* Implement a pure, exhaustive `remapPlayerIdInGameStates(oldId, newId)` helper covering all 6 game state shapes + bot `ownerId`s, and unit-test every game state.
- **Ghost connection race when resuming a seat:** A reconnecting phone may connect before the host's old WebRTC DataChannel fires `close`.
  - *Mitigation:* When `JOIN_REQUEST` resumes an existing seat (`oldId !== newId`), explicitly close & remove `oldId` from `peerService.connections` *without* triggering a spurious `PLAYER_DISCONNECTED` for the newly resumed seat.
- **Auto-reconnect storm or infinite loop:** Reconnecting on `visibilitychange` + `close` + heartbeat timeout could stack concurrent `joinRoom` attempts or fight an intentional disconnect/kick.
  - *Mitigation:* Single serialized reconnect state machine with bounded exponential backoff (1s, 2s, 4s, 8s, max 5 tries), suppressed on `intentionalDisconnect` or `KICK`, and cancelled immediately upon connection open.
- **Two legitimate players sharing a default name (`"Player"` + `"🧠"`):** A naive name fallback could hijack someone else's seat.
  - *Mitigation:* Primary match is always persistent `clientId` (works for both connected and disconnected seats). Secondary fallback (`name + avatar`) applies **only** when the incoming player has no matching `clientId`, the target seat is a human with `connected === false`, the name is non-default (not `"Player"`/`"Host"`), and **uniquely** matches exactly 1 offline seat.
- **Host promotion race (`unavailable-id`):** Old host may still hold the room PeerJS ID for ~300–1000ms while tearing down.
  - *Mitigation:* Retry `promoteToHost(code)` up to 4 times with 600ms spacing on `unavailable-id`, and let non-host peers reconnect using the bounded retry loop.

### Acceptance Criteria
1. Refreshing the page, switching apps and returning, or suffering a brief WebRTC drop (including DuckDuckGo) **resumes the exact same player seat** (same name, team, ready state, score, active drawing/card/turn) with **zero duplicate player cards**.
2. Host and clients run a lightweight DataChannel heartbeat; dropping offline shows a clear `"Reconnecting..."` status banner and auto-recovers on return to foreground (`visibilitychange` / `online`).
3. Clicking the Crown button on Display (or Host) to promote a player to host/controller transfers host cleanly across all 6 games with **zero duplicated players**, preserving the Display as a connected spectator.
4. Host and Lobby Controller can **Kick** any non-self human player (online or offline) from the lobby/setup roster; kicked clients receive `KICK`, see a clear notice, and do not auto-rejoin. Offline players are visually badged (`Offline`).
5. Chaos answers never fire proactively while humans are still active:
   - `Chaos` bots wait until all connected humans required for that simultaneous step/phase have submitted (or act normally on solo bot turns / all-bot rooms).
   - Brief disconnects (< 30s) do **not** immediately downgrade a player's Gemini bots to Chaos.
   - `Chaos-fill waiting` defaults to filling **offline** waiting seats first, stays hidden/gated behind a 20s grace period for all-online waits, and requires a 2-tap confirm before overwriting active connected humans.
   - `Answer for me` is styled as a subtle secondary action separated from Submit to prevent mobile mis-taps.
6. `SketchCanvas` cannot get permanently trapped in multitouch/pinch mode: zombie pointers are auto-pruned by lifecycle listeners + staleness rules, `fill` never leaks a pointer, and a 1-tap reset pill appears whenever zoomed or in multitouch state.

### Negative-Space Considerations (What NOT to Do)
- Do **not** kick players automatically on brief disconnects (mobile app-switches should preserve their seat and scores).
- Do **not** include `clientId` in `HumanTraceRecord` or any exported JSONL/feedback payload.
- Do **not** break all-bot / solo playtest flows (when 0 connected humans are expected for a step, Chaos bots must still run after their normal short delay so bots-only simulations never stall).
- Do **not** touch untracked `docs/reply-procedrawal-v2-parity.md`.

---

## 2. Step-by-Step Implementation Plan

### Step 1: Persistent Client Identity & Pure Seat-Resumption / State-Remap Module
- **Files:** `src/types/network.ts`, `src/config/brand.ts`, `src/network/reconnectLogic.ts` (new)
- Add `clientId?: string` to `Player` (and `PlayerProfile`), plus `KICK_PLAYER` message type.
- Add `getOrCreateClientId()` helper using `localStorage` (`bw_client_id`) with `sessionStorage` and in-memory fallback (never throws in strict privacy browsers).
- Implement pure, unit-testable functions in `src/network/reconnectLogic.ts`:
  - `resolveReturningSeat(players, incomingPlayer)` → returns `{ matchedPlayer, matchKind: 'peer_id' | 'client_id' | 'offline_profile' | 'new' }`.
  - `upsertResumedPlayer(players, incomingPlayer)` → updates seat in place (preserving `team`, `ready`, `role`, `traceOptOut`, `isHost` appropriately while updating `id`, `clientId`, `connected: true`), returning `{ players, remappedFromId?: string }`.
  - `remapPlayerIdInAllGames(oldId, newId, states)` → exhaustively rewrites `oldId -> newId` across:
    - `SpectrumGameState` (`currentClueGiverId`, `guesses`, `scores`, `roundHistory`)
    - `CipherGameState` (`whiteTeam`/`blackTeam` `last*Id`, `currentTurn`, `parallelTurns`, `lastRevealTurns`, `history` including `interceptVotes`/`decryptVotes`/`*TiedVotes`)
    - `SketchGameState` (`playerOrder`, `chains[*].entries[*].authorId`, `chains[*].bluffs`, `chains[*].voteOptions` (`id`/`authorId`/`mergedAuthorIds`), `chains[*].votes`, `scores`, `lastFinalePoints`)
    - `BiddingWarGameState` (`playerOrder`, `firstBidderId`, `activePlayerId`, `stacks`, `wonPiles`, `currentCards`, `exactBonusWinnerId`, `lastRoundWinnerId`, `warCards`, `warLastBidderId`, `warCallerId`, `warWinnerId`, `warHistory`, `personalities`, `history`, `winnerId`)
    - `CancelOutGameState` (`playerOrder`, `currentGuesserId`, `submittedHints`, `evaluatedHints`, `history`)
    - `PoisonPillGameState` (`playerOrder`, `playerStates`, `activePlayerId`, `highBidderId`, `lastFlipped`, `roundOutcome`, `winnerId`)
    - Bot `ownerId` references in `players`.

### Step 2: Heartbeat, Silent-Drop Detection, Safe Connection Replacement & Auto-Reconnect
- **Files:** `src/network/peerService.ts`, `src/network/NetworkContext.tsx`, `src/App.tsx`, `src/components/lobby/LobbyView.tsx`, `src/components/display/TvDisplayStage.tsx`
- In `PeerService`:
  - Implement 8s DataChannel `HEARTBEAT` / `HEARTBEAT_ACK` loop on client (and host responds `HEARTBEAT_ACK` immediately). If no ack/data arrives within 20s, treat connection as dead and emit `HOST_DISCONNECTED` / trigger client reconnect.
  - On host: add `evictConnection(peerId, silent = true)` so when a client resumes on a `newId`, the stale `oldId` DataChannel is closed without firing a fake `PLAYER_DISCONNECTED` for the resumed player.
  - On host & client: listen to `peer.on('disconnected')` (signaling server blip) and call `peer.reconnect()` with guard.
  - In `promoteToHost(code)`: retry up to 4 times (600ms delay) on `unavailable-id` so handoffs never fail while the old host is closing.
  - Attach `clientId` to every `JOIN_REQUEST` payload automatically.
- In `NetworkContext.tsx`:
  - Wire `JOIN_REQUEST` through `upsertResumedPlayer` + `remapPlayerIdInAllGames` + `peerService.evictConnection(remappedFromId, true)` + broadcast updated `ROOM_UPDATE` containing all 6 game states!
  - Sync `localPlayer` from `data.players.find(p => p.id === peerService.getLocalPlayerId())` on `ROOM_UPDATE` so role/team/host changes never drift.
  - Add client auto-reconnect manager:
    - On `visibilitychange` (returning to foreground) or `online`: if client is in a room (`roomCodeRef.current`) and DataChannel is closed or stale, immediately attempt silent `joinRoom(code, profile)` using the same `clientId`.
    - On `HOST_DISCONNECTED`: first try reconnecting to the existing host (`1s`, `2.5s`) before running `executeHostFailover` — avoids accidental split-brain failover when only *one* player's phone (e.g. DuckDuckGo) dropped while the host is still alive!
  - Fix `broadcastHandoffIfHost` & `executeHostFailover` & `passHostTo`:
    - Include all 6 game states (`spectrum`, `cipher`, `sketch`, `biddingWar`, `cancelOut`, `poisonPill`) in `HOST_HANDOFF` and `executeHostFailover`.
    - Remap the promoted host's `oldId -> newHostPeerId` in all 6 game states!
    - Mark other non-bot players `connected: false` in the handoff snapshot so they cleanly resume in place via `clientId` when they reconnect 1.2–1.5s later — **zero duplicates**.
    - Keep `passHostTo`'s demoted Display in `snapshotPlayers` as `isHost: false, connected: false` so it also resumes cleanly without duplication.
  - Add a subtle, non-blocking `"Reconnecting..."` banner (with manual `"Retry Now"` button) in `App.tsx` / `LobbyView.tsx` when `status === 'connecting'` or `'disconnected'` while `roomCode` is set.

### Step 3: Host & Lobby Controller Kick Support + Offline Player Indicator
- **Files:** `src/network/NetworkContext.tsx`, `src/components/lobby/GameSetupPanel.tsx`, `src/components/lobby/LobbyView.tsx`, `src/components/display/TvDisplayStage.tsx`
- Add `kickPlayer(playerId: string)` to `NetworkContext`:
  - Authorized for `isHost` or `canControlLobby` (cannot kick self or host).
  - Non-host controller sends `KICK_PLAYER` to host; host sends `{ type: 'KICK', payload: { reason } }` to target peer, closes their connection silently, removes them from `players`, and broadcasts `ROOM_UPDATE`.
  - Receiving `KICK` sets `intentionalDisconnectRef.current = true` (preventing auto-reconnect!), clears room state, and shows a clear notice on the join screen (`"You were removed from the room by the host."`).
- In `GameSetupPanel.tsx` & `TvDisplayStage.tsx`:
  - Show an `Offline` pill + dimmed styling when `!p.isBot && !p.connected`.
  - Add a Kick (`UserX` / `X`) button on non-self human player cards for `canControlLobby` (works for both offline ghosts and stray/duplicate players).

### Step 4: Last-Minute Chaos Fill (Not Proactive)
- **Files:** `src/network/NetworkContext.tsx`, `src/network/handoffLogic.ts`, `src/games/sketch/SketchGame.tsx`, `src/games/spectrum/SpectrumGame.tsx`, `src/games/cancelOut/CancelOutGame.tsx`, `src/games/cipher/CipherGame.tsx`, `src/games/poisonPill/PoisonPillGame.tsx`
- **Delay orphaned-bot downgrade (`downgradeOrphanedBots`):**
  - Instead of downgrading a disconnected player's Gemini bots immediately on `PLAYER_DISCONNECTED`, start a 30s per-player grace timer; cancel it if the player reconnects via `JOIN_REQUEST`!
  - On explicit `passHostTo` from Display: if the Display stays in the room (not leaving), do not immediately downgrade bots on handoff unless the new host has no API key AND the bot cannot run—if it must fall back, treat it as a last-minute fill rather than firing at 1.2s.
- **Make `Chaos` bots wait as a last-minute fill in simultaneous phases:**
  - Add a small pure helper `shouldChaosBotActNow(bot, pendingConnectedHumanIds)` in `handoffLogic.ts`:
    - If `bot.botType !== 'chaos'`, returns `true` (Gemini / Local / Strategy bots run normally).
    - If `bot.botType === 'chaos'` and there are still `pendingConnectedHumanIds.length > 0` for the current simultaneous step (`Sketch` `STEP_ACTIVE`/`FINALE_BLUFF`/`FINALE_VOTE`, `Spectrum` `GUESSING`, `Cancel-Out` `HINTING`), return `false` — Chaos waits until connected humans submit (and then fires cleanly in ~600ms so the round never hangs!).
    - When `pendingConnectedHumanIds.length === 0` (humans finished, or all-bot room, or solo bot turn like Clue-Giver/Guesser), return `true`.
- **Guard `Chaos-fill waiting` & de-emphasize `Answer for me` across games:**
  - Add a shared small `ChaosFillButton` component (e.g. `src/components/common/ChaosFillButton.tsx`):
    - Accepts `offlineWaitingCount`, `onlineWaitingCount`, `phaseKey`, `onFillOffline`, `onFillAll`, `graceSeconds = 20`.
    - If `offlineWaitingCount > 0`: immediately shows `"Fill N offline"` (fills **only** disconnected players, never overwriting connected humans!).
    - If `offlineWaitingCount === 0` and `onlineWaitingCount > 0`: stays hidden during the first `graceSeconds` (20s) of each phase, then shows `"Chaos-fill waiting"` with a 2-tap confirmation (`"Confirm fill N active?"`) before overwriting live players.
  - Wire `ChaosFillButton` into `SketchGame`, `SpectrumGame`, `CancelOutGame`, and `CipherGame`.
  - Keep `Answer for me` as a compact, lower-emphasis secondary button positioned away from primary Submit so mobile users never accidentally trigger a chaos submission.

### Step 5: Bulletproof `SketchCanvas` Multitouch & Pinch State Machine
- **Files:** `src/games/sketch/pointerTracker.ts` (new), `src/games/sketch/SketchCanvas.tsx`
- Create `src/games/sketch/pointerTracker.ts` with pure, testable pointer map logic:
  - Tracks `{ x, y, pointerType, lastSeen }` per `pointerId`.
  - `pruneStalePointers(map, now, incoming)`: evicts any entry idle `> 2500ms`, evicts stale mouse pointers if `buttons === 0`, and evicts old entries `> 1200ms` when a fresh primary touch starts.
  - Caps active gesture pointers cleanly (never deadlocks at `size > 2`).
- Update `SketchCanvas.tsx`:
  - Immediately clear pointer from tracker after `tool === 'fill'` tap so fill never leaks a pointer.
  - Add `onLostPointerCapture={finishStroke}` on `<canvas>`.
  - Add `window` listeners for `pointerup`, `pointercancel`, `blur`, and `document` `visibilitychange` that clear zombie pointers & reset `pinchRef` cleanly.
  - Track `isPinching` UI state (briefly visible during 2-finger gesture or if zoom > 1.01) with a 1-tap **"Reset Zoom / Touch"** button that calls `resetInteractionAndZoom()` (clears pointers, cancels pinch, resets zoom to `1x`).

### Step 6: Verification & Automated Tests
- **New unit tests:**
  - `src/network/__tests__/reconnectLogic.test.ts`:
    - `clientId` seat resumption (same Peer ID, changed Peer ID, renamed player, Display role preservation).
    - Secondary offline-profile fallback (matches unique offline named player; does NOT hijack connected player or ambiguous `"Player"`).
    - Exhaustive `remapPlayerIdInAllGames` tests across all 6 games (`spectrum`, `cipher`, `sketch`, `bidding_war`, `cancel_out`, `poison_pill`) + bot `ownerId`s.
    - `shouldChaosBotActNow` (waits for connected humans; fires when humans finish or in all-bot room; ignores offline humans).
  - `src/games/sketch/__tests__/pointerTracker.test.ts`:
    - Single-finger draw, 2-finger pinch enter/exit, zombie pointer eviction after timeout, fresh primary touch recovery, `size > 2` recovery without deadlock, `fill` tap non-leak.
- **Run full verification suite:**
  - `npm test` (Vitest — all existing + new tests green).
  - `npm run build` (`tsc -b && vite build` — zero TS or bundle errors).
- **Self-review & version bump:**
  - Audit diff for any edge cases, confirm `traceExport.ts` never exports `clientId`, bump version to `0.9.8`, write review/finish notes to disk.
