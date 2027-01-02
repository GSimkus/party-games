# Release & Verification Summary — v0.9.8

**Date:** 2027-01-01  
**Plan:** `docs/plan-reconnect-resilience-and-multitouch.md`

## Changes Implemented

### 1. Reconnect Resilience & Zero-Duplicate Seat Resumption
- **`src/network/reconnectLogic.ts` (new):**
  - Persistent per-device `clientId` (`bw_client_id` in `localStorage` with `sessionStorage` + in-memory fallback for strict privacy browsers like DuckDuckGo). Never exported in `HumanTraceRecord`.
  - `resolveReturningSeat` & `upsertResumedPlayer`: matches returning players by `peer_id` → `client_id` → unique offline non-default `name + avatar` fallback, preserving `team`, `ready`, `role`, `traceOptOut`, `isHost`, and custom name while remapping bot `ownerId`s.
  - `remapPlayerIdInAllGames`: exhaustively rewrites `oldId -> newId` across all 6 active game states (`spectrum`, `cipher`, `sketch`, `bidding_war`, `cancel_out`, `poison_pill`).
- **`src/network/peerService.ts`:**
  - Implemented 8s DataChannel `HEARTBEAT` / `HEARTBEAT_ACK` keepalive with 22s stale-link detection.
  - Added `peer.on('disconnected')` signaling auto-reconnect, `evictConnection(peerId, silent)` to close stale channels without bogus disconnects, `promoteToHost` retry on `unavailable-id`, 12s join timeout, and `this.peer !== peer` stale-close guard.
- **`src/network/NetworkContext.tsx`:**
  - Foreground (`visibilitychange` / `online`) auto-reconnect with bounded backoff (`900ms`, `2s`, `3.8s`, `6s`), trying the live host before triggering failover (prevents single-phone split-brain).
  - Fixed `HOST_HANDOFF`, `executeHostFailover`, and `passHostTo` to carry all 6 game states, remap the promoted host's own ID, and keep all other players + Display resumable in place via `clientId` with zero duplicates.
  - Synced `localPlayer` from `ROOM_UPDATE` and cleared all 6 game states on `disconnect()`.
  - Added non-blocking `"Reconnecting..."` + **Retry** banners in `src/App.tsx`, `src/components/lobby/LobbyView.tsx`, and `src/components/display/TvDisplayStage.tsx`.

### 2. Explicit Leave Removal, Stale-Peer Sweeper & Kick Controls
- Added `LEAVE_ROOM` message on client `disconnect()` (with a brief 60ms flush before closing WebRTC) and `hostLeaving: true` on host `disconnect()` so players who explicitly click **Leave / Exit** are immediately dropped from the room rather than lingering as offline ghosts.
- Added a 10s host-side heartbeat sweeper (`HOST_PEER_STALE_MS = 28s`) in `src/network/peerService.ts` so silently killed mobile tabs whose WebRTC channels never emit `close` are still detected and marked `Offline`.
- Updated `SketchGame` and `CancelOutGame` offline-fill counters so both disconnected and mid-game departed seats are fillable via `"Fill N offline"`.
- Wired `KICK_PLAYER` (controller → host) and `KICK` (host → client, suppressing auto-reconnect and displaying removal notice).
- Added Kick (`UserX`) buttons and `Offline` badges in `src/components/lobby/GameSetupPanel.tsx` and `src/components/display/TvDisplayStage.tsx`.

### 3. Last-Minute Chaos Fill (Not Proactive)
- Delayed orphaned Gemini bot downgrade (`downgradeOrphanedBots`) behind a 30s reconnect grace timer (cancelled automatically if the owner resumes).
- Added `shouldChaosBotActNow` in `src/network/handoffLogic.ts` so `Chaos` bots wait until all connected humans required for simultaneous steps (`Spectrum`, `Sketch`, `Cancel-Out`) have submitted before filling in.
- Added shared `src/components/common/ChaosFillButton.tsx`: fills **only offline** players first when disconnected seats are blocking, gates online fills behind a 20s grace window + 2-tap confirmation, and wired it across `SketchGame`, `SpectrumGame`, `CancelOutGame`, and `CipherGame`. De-emphasized `Answer for me` away from primary Submit buttons.

### 4. Multitouch Escape & Sketch UI Tweaks
- **`src/games/sketch/pointerTracker.ts` (new) & `src/games/sketch/SketchCanvas.tsx`:**
  - Timestamped pointer tracking with stale-pointer auto-eviction (`2.5s` / `1.2s` on fresh primary touch), immediate pointer release on `tool === 'fill'`, max-2 pointer cap (no `size > 2` deadlock), `onLostPointerCapture` + `window` `pointerup`/`pointercancel`/`blur` + `visibilitychange` cleanup, and a 1-tap **"Reset Touch / Zoom"** escape pill.
- **Pass the Picture independent chain browsing:** `SketchGame.tsx` and `TvDisplayStage.tsx` now track their own local `viewingChainIndex` / `tvChainIndex` during `CHAIN_REVEAL` so each player can browse chains independently without switching everyone else's screen.
- **Doodle-Lie instructions:** Updated prompts/labels in `SketchGame.tsx` and `TvDisplayStage.tsx` to ask players to make their **best guess**.

## Self-Review & Verification
- Verified `traceExport.ts` does not reference or export `clientId`.
- Caught and fixed stale `oldConn.on('close')` race in `peerService.ts` via `this.peer !== peer` guard.
- Added 13 new unit tests across `src/network/__tests__/reconnectLogic.test.ts` and `src/games/sketch/__tests__/pointerTracker.test.ts`.
- Verified with `npm test` (21/21 files, 138/138 tests passing) and `npm run build` (clean `tsc && vite build`).
