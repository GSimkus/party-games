# Plan: Streamlined Entry, In-Lobby Profile/Ready, Violet/Plum Theme & TV Lobby QR

## Brief Brainstorm
- **Goals (from playtest feedback):**
  1. Remove name/icon/color controls from the initial entry screen — users only choose **Join** (with room code), **Host (Player)**, or **Host (TV Display)**.
  2. Move **name, avatar, expanded 12-color picker**, and **Ready Up** toggle into the **Lobby**; bots auto-ready; allow **Host** or **first connected controller** (when host is TV Display) to pick the game and launch once ready.
  3. Make the **QR code huge and central** on the TV Display during the lobby.
  4. Give the **Lobby** (and entry screen + TV lobby) a **rich violet/plum** tabletop theme (`.tex-hub`) with complementary warm **cream** cards.
  5. Fix TV lobby message: never say *"Ready to play Spectrum"* when no game has started / no players are ready — show an honest join + ready lobby stage.
- **Constraints:**
  - Keep existing P2P `JOIN_REQUEST` / `ROOM_UPDATE` protocol intact (just add optional `ready?: boolean` on `Player`).
  - Keep `firstController` controls lightweight (client can send `SETTINGS_UPDATE`? Or keep settings controlled by Host + allow first controller to trigger `START_GAME` / `UPDATE_SETTINGS` via Host message handler!). Yes — adding `UPDATE_SETTINGS` and `START_GAME` peer messages handled by Host makes TV-hosted rooms 100% controllable from the first phone!
- **Acceptance Criteria:**
  - Entry screen has zero name/icon/color inputs — only `Room Code + Join`, `Host (Player)`, and `Host (TV Display)`.
  - Lobby lets players customize name, avatar, 12 colors, and toggle **Ready Up**.
  - `.tex-hub` is rich violet/plum with warm cream cards.
  - TV lobby renders on `.tex-hub` with a large central QR code (`w-64/w-72`), big room code, live player/ready roster, and honest waiting message (never `"Ready to play Spectrum"` when empty).
  - `npm test`, `npm run build`, and `npx cf deploy --dry-run` pass cleanly.

## Steps
1. Add `ready?: boolean` to `Player` (`src/types/network.ts`) and handle `UPDATE_SETTINGS` / `START_GAME` peer messages on Host in `src/network/NetworkContext.tsx` (auto-marking bots `ready: true`).
2. Update `.tex-hub` in `src/index.css` to rich violet/plum with warm cream cards + update `theme-color` in `index.html`.
3. Streamline `src/components/lobby/LobbyView.tsx`: clean 3-action entry card + in-lobby profile editor (name, avatar, 12 colors) + Ready Up button + `canControlLobby` (Host or first controller when Host is TV).
4. Redesign lobby state of `src/components/display/TvDisplayStage.tsx`: violet/plum surface when no game is active, giant centered QR code + room code, live ready roster, honest status message.
5. Run `npm test`, `npm run build`, `npx cf deploy --dry-run`, commit & push to `origin/main`.
