# Brainstorm & Plan: Unified 2-Stage Themed Lobby & Strategy Bot Polish

## 1. Problem Statement & Root Causes
Real-world playtesting in **Host (Display)** mode (especially with **Bidding War**) surfaced three tightly connected UX bugs:

1. **Strategy bots masquerade as `Local AI (bge-small)`:**
   - Both `LobbyView` and `TvDisplayStage` passed `type: 'local'` when adding `Balanced`, `Aggressive`, or `Conservative` bots.
   - `TvDisplayStage` also omitted `name`, causing `NetworkContext.addBot` to fall back to `Local AI (bge-small)` with `botModel: 'bge-small'` and `avatar: '🧠'`.
   - Worse, `addBot('local', ...)` eagerly called `localBotService.ensureLoaded()`, downloading the ~33 MB ONNX/bge-small embedding model for strategy games that never use embeddings!
2. **Bots are opaque and uneditable from the Display (and mostly uneditable from Player Lobby):**
   - `TvDisplayStage` only renders name + avatar + remove `X` — no personality badge, no way to tell what kind of bot it is, no team toggle for Cipher, and no way to change a bot's icon, name, color, or personality.
   - `LobbyView` lets you cycle personality, but still doesn't let you edit a bot's avatar/icon, name, or color.
3. **Host (Display) and Host (Player) have completely different lobby flows:**
   - `LobbyView` (Player Host) has the 2-stage flow (Stage 1: 6 visual game boxes → Stage 2: game-specific setup panel).
   - `TvDisplayStage` (Display Host) still uses a flat 1-screen layout with a raw `<select>` dropdown and zero game-specific settings (no Blind Guessing toggle, Cipher Consensus mode, Sketch Mode, etc.).
   - Even in `LobbyView`, Stage 2 is always a generic cream box rather than opening into a game-themed setup menu.

---

## 2. Brainstorm

### Goal
Make **Host (Display)** and **Host (Player)** share the exact same intuitive 2-stage lobby mental model:
- **Stage 1 (Game Shelf):** Pick a game by clicking its tactile box (on Display mode, keep a clean QR + room code header/card right alongside so phones can join at any time).
- **Stage 2 (Themed Game Setup):** Opening a game box transitions into a **themed setup screen** tailored to that game's visual identity, showing:
  - Game-specific rules/settings (e.g., Blind Guessing, Cipher Consensus + team assignment, Sketch Mode, Cancel-Out rounds/guesses, Bidding War war-flip animation & 2-seat duel indicator, Poison Pill 2–6 seat indicator).
  - Clean, game-appropriate bot controls (**Strategy bots** with distinct icons/colors/badges that NEVER trigger `bge-small`, vs **LLM/Local/Chaos bots** for word/drawing games).
  - **Bot customization** directly from the roster (on both Display and Player Lobby): click a bot's avatar/edit button to change its **icon**, **name**, **color**, **personality** (for strategy games), or **team** (for Cipher).
  - Persistent compact QR/Room Code access in Stage 2 (clickable to enlarge on Display or Player Lobby) so late-joining friends can always scan in.

### Constraints
- **Zero-regression P2P sync:** Any bot edit (`UPDATE_BOT`) must replicate cleanly over PeerJS `ROOM_UPDATE` whether initiated by the Host directly (Display or Player Host) or by a non-host Room Leader controlling a Display-hosted room.
- **No unnecessary downloads:** Strategy bots (`BotType = 'strategy'`) must NEVER invoke `localBotService.ensureLoaded()` or show the `bge-small` download progress banner.
- **Cross-game bot resilience:** If a host adds a `strategy` bot in Bidding War and then switches back to Spectrum/Cipher/Sketch/Cancel-Out, that bot must gracefully degrade to Chaos/fallback behavior (never hang) and clearly display its badge so the user isn't confused. Conversely, an LLM/Local bot kept when switching into Bidding War/Poison Pill still displays and lets you cycle its strategy personality.
- **Tactile visual language:** Keep all themed Stage 2 panels crisp, legible, and consistent with each game's existing surface/card palette (no `slate-950`, `indigo-*`, or `backdrop-blur`).
- **Bundle & tests:** Preserve all 118+ Vitest tests, add new unit tests for `strategy` bot creation/fallback and `updateBot`, and keep production assets well under the 25 MiB limit.

### Risks & Mitigations
- **Risk: Stage 2 on Display hides the QR code when people are still trying to join.**
  - *Mitigation:* In Display mode, Stage 1 features the large prominent QR code + 6 game boxes below it; Stage 2 keeps a compact scannable QR card + Room Code right in the header/sidebar (with a 1-click "Expand QR" toggle if someone at the back of the couch needs to scan).
- **Risk: Changing `BotType` breaks existing switch/if checks across `botService`, `sketchBotService`, or `NetworkContext`.**
  - *Mitigation:* Audit every reference to `botType` (`=== 'local'`, `=== 'gemini'`, `=== 'chaos'`) so `'strategy'` safely hits the Chaos fallback path in LLM/drawing games and never tries to call `localBotService` or Gemini.
- **Risk: Display-hosted room where a phone is the Room Leader (`canControlLobby`) vs PC Display is Host.**
  - *Mitigation:* `lobbyStage` (`'pick' | 'setup'`) stays synced or controllable cleanly: if Display Host clicks a box, Display enters Stage 2; if a phone Room Leader selects a game, `roomSettings.gameId` updates and Display can reflect the chosen game's themed setup card (or let Display click into/out of Stage 2 freely).

### Negative-Space Considerations (What NOT to Do)
- Do **not** force players to pick a game before joining — phones scanning the QR on Stage 1 OR Stage 2 join immediately.
- Do **not** remove `← Change Game` — switching games mid-lobby must stay 1 click away.
- Do **not** invent complex nested modals for every single bot edit — a lightweight inline popover or compact `EditBotModal` (name, emoji icon grid, color swatches, personality/team selector) keeps tweaking snappy on both TV/desktop and phones.
- Do **not** over-clutter Stage 2 with fake/unwired settings — only expose settings that actually affect gameplay (plus real options like `cancelOutRounds` or `biddingWarAnimateFlips` if we wire them cleanly into `RoomSettings`).

### Acceptance Criteria
1. Clicking **Balanced**, **Aggressive**, **Conservative**, or **Chaos** in Bidding War or Poison Pill creates a bot with `botType: 'strategy'` (or `'chaos'` for Chaos), a distinct personality-matched default icon (`⚖️`, `⚔️`, `🛡️`, `🎲`), clear name (e.g., `Conservative Bot` — never `Local AI (bge-small)`), and **does not** load `bge-small`.
2. Both **Host (Display)** and **Host (Player)** use the same 2-stage flow: click one of the 6 game boxes → opens a **game-themed Stage 2 setup view** with that game's palette, settings, bot toolbar, and launch controls.
3. On both **Display** and **Player Lobby**, every bot chip clearly shows what kind of bot it is (personality badge for strategy games; model / `LOCAL AI` / `CHAOS` badge for word/drawing games) and lets the host/leader tweak its **icon, name, color, personality, and team** with 1–2 clicks.
4. Switching games preserves the room roster without crashes or hangs (strategy bots cleanly fall back in word games; word bots use their selectable personality in strategy games).
5. All unit/simulation tests + TypeScript + Vite production build pass cleanly.

---

## 3. Step-by-Step Implementation Plan

### Step 1: First-Class Strategy Bots & `updateBot` Network Action
- **`src/types/network.ts`**:
  - Extend `BotType = 'gemini' | 'chaos' | 'local' | 'strategy'`.
  - Add optional game-specific settings to `RoomSettings` that users can tune in Stage 2:
    - `cancelOutRounds?: number` (default auto `2 per player`)
    - `biddingWarAnimateFlips?: boolean` (default `true`)
- **`src/config/games.ts`**:
  - Add personality presentation metadata to `STRATEGY_PERSONALITIES` (`icon`, `color`, `shortBadge`, `defaultName`) and add a `GAME_THEMES` map (surface/header/accent/text classes & short rules summary per `GameId`) so Stage 2 theming is single-source-of-truth.
- **`src/network/NetworkContext.tsx`**:
  - Update `addBot` so when `type === 'strategy'`, it uses the personality's default icon/color/name (`⚖️ Balanced Bot`, `⚔️ Aggressive Bot`, `🛡️ Conservative Bot`, `🎲 Chaos Bot`), leaves `botModel: undefined`, and **never** calls `localBotService.ensureLoaded()`.
  - Add `updateBot(botId: string, patch: Partial<Pick<Player, 'name' | 'avatar' | 'color' | 'botPersonality' | 'team'>>)` + `UPDATE_BOT` P2P message handler so both Host (Display/Player) and Room Leader can customize any bot's icon, name, color, personality, or team.
  - Wire `roomSettings.cancelOutRounds` into `initCancelOutState` in `startActiveGameOnHost`.
  - Pass `biddingWarState`, `cancelOutState`, `poisonPillState` cleanly in `addBot`/`removeBot`/`updateBot`/`setBotPersonality`/`setPlayerTeam` `hostBroadcastRoomUpdate` calls.

### Step 2: Extract Shared 2-Stage Lobby Components
Create clean, reusable components in `src/components/lobby/`:
- **`src/components/lobby/GameBoxGrid.tsx`**:
  - Renders all 6 tactile game boxes (including upgraded box badges/art for Bidding War, Cancel-Out, and Poison Pill so all 6 look cohesive).
  - Clicking a box selects the game (`updateSettings({ gameId })`) and transitions into Stage 2 (`onSelectGame(gameId)`).
- **`src/components/lobby/EditBotModal.tsx`** (compact tactile card modal):
  - Allows editing any bot's **Name**, **Icon (emoji palette)**, **Color swatch**, **Strategy Personality** (with blurb), and **Team** (when in Cipher).
  - Works identically on Display Host (PC/TV) and Player Host (phone/desktop).
- **`src/components/lobby/GameSetupPanel.tsx`**:
  - Renders the **themed Stage 2 setup menu** for the currently selected `roomSettings.gameId`:
    - Themed banner header using `GAME_THEMES[gameId]` (e.g., Olive Drab War Room for Bidding War, Retro Stage Midnight/Brass for Cancel-Out, Apothecary Glass & Crimson for Poison Pill, Dossier for Cipher, Sketchbook for Pass the Picture, Felt & Gold for Spectrum) + `← All Games` button + seat cap badge (`2 Players`, `3–8 Players`, etc.).
    - Game-specific settings strip:
      - *Spectrum*: Blind Guessing toggle + Points to Win (`6 / 10 / 15`).
      - *Cipher*: Rotating Guesser vs Majority Vote selector.
      - *Pass the Picture*: Mode selector (`Pass the Picture + Doodle-Lie`, `Classic`, `Doodle-Lie Quick Play`).
      - *Bidding War*: 2-seat duel note + card flip animation toggle (`biddingWarAnimateFlips`).
      - *Cancel-Out*: Rounds selector (`Auto (2/player)`, `6`, `8`, `12`).
      - *Poison Pill*: 2–6 player trap overview + quick start hint.
    - Game-aware Bot Toolbar:
      - Strategy games (`bidding_war`, `poison_pill`): `+ ⚖️ Balanced`, `+ ⚔️ Aggressive`, `+ 🛡️ Conservative`, `+ 🎲 Chaos` (all creating `type: 'strategy'` bots — zero `bge-small`!).
      - Word/drawing games: `+ Chaos`, `+ Local AI`, `+ AI Bot`, + Settings gear.
    - Roster Grid with clear badges & inline controls:
      - Every bot shows its distinct icon, name, **clear role/type badge** (e.g., `CONSERVATIVE`, `AGGRESSIVE`, `LOCAL AI`, `FLASH`, `CHAOS`), overflow `Spectating (Full)` badge when over seat cap, 1-click personality cycle button (strategy games), 1-click team toggle (Cipher), **Edit (pencil/icon)** button opening `EditBotModal`, and Remove (`X`) button.
    - Launch bar with `Start <Game>` button, `getLaunchIssue()` inline alert/warning, and optional compact QR toggle when in Display mode.

### Step 3: Wire Both `LobbyView.tsx` and `TvDisplayStage.tsx` to the Shared 2-Stage Flow
- **`src/components/lobby/LobbyView.tsx`**:
  - Replace duplicated Stage 1 boxes & Stage 2 panel with `<GameBoxGrid />` and `<GameSetupPanel />`.
  - Preserve all Player Lobby features (Your Identity card, Ready Up button, Share QR modal, Pass Host crown).
- **`src/components/display/TvDisplayStage.tsx`**:
  - Upgrade the TV Lobby to the exact same 2-stage flow!
    - **Stage 1 (`'pick'`)**: Prominent QR + Room Code join banner at top, live joined players strip, and the 6-box `<GameBoxGrid />` right below — click any game box to open its themed setup menu!
    - **Stage 2 (`'setup'`)**: Compact QR + Room Code badge in the header (clickable to expand full-size QR overlay at any time) + the full themed `<GameSetupPanel />` where you can add/edit strategy or AI bots, customize icons/names/personalities, tweak game settings, and click `Start <Game>`.
  - Also sync `biddingWarAnimateFlips` into `BiddingWarGame.tsx` initial `animateFlips` state if configured in `roomSettings`.

### Step 4: Verify & Test
- Add unit tests in `src/config/__tests__/games.test.ts` covering `STRATEGY_PERSONALITIES` metadata, `GAME_THEMES` coverage across all 6 `GameId`s, and `botType: 'strategy'` fallback safety.
- Run `npm test` (confirm 100% pass across all suites).
- Run `npm run build` (`tsc && vite build`, confirm zero TypeScript or bundler errors).
- Optionally preview locally or verify in browser if desired before committing/pushing.
