# Plan: QR Auto-Join, TV/Controller Bot Controls, Per-Bot Owner & Host Handoff

## Brief Brainstorm
- **Goals:**
  1. **QR / Link Auto-Join:** When `?room=CODE` is in the URL, automatically join on mount (once per page load); on error, stay on the entry card with the room code pre-filled so the user can retry.
  2. **Bot Controls Everywhere:** Switch `LobbyView`'s bot toolbar + bot team/remove buttons from `isHost` to `canControlLobby` (so the first controller on a TV-hosted room can manage bots), AND add a compact **Host Controls** bar (`+ Chaos`, `+ Local AI`, `+ AI Bot`, `Settings`, game selector, `Start`) right inside the **TV Lobby** (`TvDisplayStage`) so TV/PC hosts can run all-bot matches or PC-hosted local bots.
  3. **Per-Bot `ownerId`:** Store `ownerId` on added bots so Gemini bots are driven by whichever device entered the API key (zero keys ever leave any browser!). If that owner disconnects, orphaned Gemini bots automatically downgrade to `chaos` (or `local` if the new host wants) with no stalled turns.
  4. **Instant + Graceful Host Handoff:**
     - Add `leaderId` (optional) so host/first-controller control is explicit.
     - Explicit **Leave / Pass Host** button + `window` `pagehide` handler broadcast `HOST_HANDOFF` (latest `roomState` + `nextHostId`) and call `peer.destroy()` immediately.
     - Clients also keep the latest `roomState` snapshot and attach a `2.5s` disconnect grace timer when the host drops; the deterministically elected surviving human reclaims `party-games-<roomCode>` and seeds from the snapshot while other peers auto-reconnect.
- **Constraints:**
  - Never transmit `geminiApiKey` over WebRTC.
  - Guard all auto-reconnect/handoff paths against double-triggers and React StrictMode double-mounts (`useRef` guards).
  - Keep existing unit tests passing and add pure-logic tests for `pickNextHostId` / `downgradeOrphanedBots`.
- **Acceptance Criteria:**
  - Opening `/?room=ABC12` auto-joins `ABC12` once without an extra tap.
  - Both TV Lobby (`TvDisplayStage`) and first controller (`LobbyView`) can add/remove bots, open Bot Settings, pick a game box, and launch.
  - `peerService.broadcastHandoffAndDestroy` fires on `pagehide` and `disconnect()`.
  - `npm test`, `npm run build`, and `npx cf deploy --dry-run` pass cleanly.

## Steps
1. Create `src/network/handoffLogic.ts` + `src/network/__tests__/handoffLogic.test.ts` (pure helpers: `pickNextHostId`, `downgradeOrphanedBots`, `getCanControlLobby`).
2. Add `ownerId?: string` on `Player` (`src/types/network.ts`) and add `destroyImmediately()` + `HOST_CLOSED` status hook in `src/network/peerService.ts`.
3. Update `src/network/NetworkContext.tsx`:
   - `ADD_BOT`, `REMOVE_BOT`, `SET_PLAYER_TEAM`, `HOST_HANDOFF`, `PASS_HOST` message handling.
   - `pagehide` listener + explicit handoff in `disconnect()` + `2.5s` disconnect grace re-election timer + `passHostTo(playerId)`.
   - Export `canControlLobby`, `passHostTo`, `setPlayerTeam`, `addBot`, `removeBot` to consumers.
   - Run **owned** Gemini bot calls on the owning device when `bot.ownerId === localPlayer.id`.
4. Update `src/components/lobby/LobbyView.tsx`:
   - Auto-join once when `?room=` is present.
   - Use `canControlLobby` for bot toolbar and bot team/remove controls.
   - Add small **Pass Host** button on player chips (for current host on human players).
5. Update `src/components/display/TvDisplayStage.tsx`:
   - Add compact **TV Host Controls** bar (`+ Chaos`, `+ Local AI`, `+ AI Bot`, `Settings`, game picker, `Start`, remove bot) inside the TV Lobby!
6. Verify with `npm test`, `npm run build`, `npx cf deploy --dry-run`, commit & push to `origin/main`.
