# Implementation Plan: Brainwave WebRTC Party Game Platform

Develop a zero-backend, statically hostable WebRTC party game suite containing two games: **Spectrum** (Spectrum / numbered-scale inspired) and **Cipher** (Cipher inspired), supporting both mobile phone controller play and shared-TV-style TV / Shared Display mode.

## User Review Required

> [!IMPORTANT]
> - **Signaling & STUN**: WebRTC connections will default to the free public PeerJS cloud signaling (`0.peerjs.com`) and Google's public STUN servers (`stun:stun.l.google.com:19302`).
> - **Zero Server Cost**: The app will be built as a single-page static bundle with hash/search routing (`?room=CODE`), making it immediately deployable to GitHub Pages, Cloudflare Pages, or Netlify.
> - **Playtesting Tweaks**: All scoring thresholds (bullseye width, std dev penalties, round limits) are structured into easily editable configuration files for quick tuning during playtesting.

## Proposed Changes

### Phase 1: Project Setup & Core Infrastructure

#### [NEW] [package.json](../package.json)
- React 19 / 18, TypeScript, Vite, Tailwind CSS, Lucide-react (icons), Canvas-confetti, PeerJS, and Vitest for testing.

#### [NEW] [vite.config.ts](../vite.config.ts)
- Vite configuration with base path support for GitHub Pages and Vitest test runner setup.

#### [NEW] [src/types/network.ts](../src/types/network.ts)
- Network protocol definitions: PeerMessage types (`JOIN`, `STATE_SYNC`, `ACTION`, `HEARTBEAT`, `KICK`), Player metadata (id, name, color, avatar, role, team), RoomState.

#### [NEW] [src/network/peerService.ts](../src/network/peerService.ts)
- PeerJS room coordinator: Host-hub star topology management, room code generation, connection listeners, message routing, auto-reconnect, and heartbeat tracking.

#### [NEW] [src/network/NetworkContext.tsx](../src/network/NetworkContext.tsx)
- React context and hooks (`useNetwork`, `useRoom`) providing connected state, player list, host status, and sendAction dispatchers to UI components.

---

### Phase 2: Audio & Lobby / TV Display System

#### [NEW] [src/utils/audioService.ts](../src/utils/audioService.ts)
- Zero-asset Web Audio API synthesizer for tactile sounds: dial tick, lock-in thud, visor opening whoosh, drumroll, buzzer, and victory fanfare.

#### [NEW] [src/components/lobby/LobbyView.tsx](../src/components/lobby/LobbyView.tsx)
- Player join / room creation interface: Room code display, copy link, QR code generator modal, player customization (name, color, avatar, team choice).
- Game selection toggle (Spectrum vs. Cipher) and Host game controls.

#### [NEW] [src/components/display/TvDisplayStage.tsx](../src/components/display/TvDisplayStage.tsx)
- Dedicated "shared-TV-style" TV / Shared Screen display mode. Large typography, ambient animations, QR code in corner, public clue displays, and dramatic reveal animations without revealing secret numbers/words.

---

### Phase 3: Game 1 — Spectrum (Spectrum / numbered-scale)

#### [NEW] [src/types/spectrum.ts](../src/types/spectrum.ts)
- State machine types: `LOBBY`, `CLUE_GIVER_THINKING`, `GUESSING`, `REVEAL`, `ROUND_SUMMARY`.

#### [NEW] [src/games/spectrum/spectrumDecks.ts](../src/games/spectrum/spectrumDecks.ts)
- 150+ curated spectrum prompt pairs across categories (Food, Pop Culture, Everyday, Absurd, Philosophical). Support for custom user-created prompt cards.

#### [NEW] [src/games/spectrum/spectrumLogic.ts](../src/games/spectrum/spectrumLogic.ts)
- Pure game logic: State reducer, target generation (0–100), guesser proximity calculation, group mean $\bar{g}$ and standard deviation $\sigma$, clue-giver score formula, and configurable threshold constants.

#### [NEW] [src/games/spectrum/RadialDial.tsx](../src/games/spectrum/RadialDial.tsx)
- Semi-circular radial gauge (0–100): Smooth drag/touch rotation, fine-tune buttons, animated visor covering/opening, target bullseye coloring, and multi-player needles with avatars.

#### [NEW] [src/games/spectrum/SpectrumGame.tsx](../src/games/spectrum/SpectrumGame.tsx)
- Controller view orchestrating Clue-Giver view (secret number + prompt card + clue submission) and Guesser view (spectrum prompt + clue banner + dial lock-in).

---

### Phase 4: Game 2 — Cipher (Cipher inspired)

#### [NEW] [src/types/cipher.ts](../src/types/cipher.ts)
- Cipher state machine, teams (White vs. Black), 4 keyword slots, 3-digit code permutations, clues, interception and miscommunication token counts.

#### [NEW] [src/games/cipher/cipherWordList.ts](../src/games/cipher/cipherWordList.ts)
- Dictionary of 300+ diverse base keywords suitable for associative clue-giving.

#### [NEW] [src/games/cipher/cipherLogic.ts](../src/games/cipher/cipherLogic.ts)
- Reducer logic: Team keyword distribution, code generation, clue recording, simultaneous interception and teammate decode verification, token award logic, and win/loss resolution.

#### [NEW] [src/games/cipher/CipherBoard.tsx](../src/games/cipher/CipherBoard.tsx)
- Interactive team screen showing secret keywords (for teammates only) and opponent clue notebook with note-taking fields.

#### [NEW] [src/games/cipher/CipherGame.tsx](../src/games/cipher/CipherGame.tsx)
- Full Cipher gameplay component handling Encryptor clue entry, Interception guessing, Decryption guessing, and round reveal.

---

### Phase 5: Verification & Quality Assurance

#### [NEW] [src/games/spectrum/__tests__/spectrumLogic.test.ts](../src/games/spectrum/__tests__/spectrumLogic.test.ts)
- Vitest unit tests verifying:
  - Exact bullseye scoring ($\pm 2.5$).
  - Tiered scoring drop-offs.
  - Clue-Giver score under high consensus vs. wide disagreement.
  - Round transitions and card rotation.

#### [NEW] [src/games/cipher/__tests__/cipherLogic.test.ts](../src/games/cipher/__tests__/cipherLogic.test.ts)
- Vitest unit tests verifying:
  - Valid 3-digit code permutation validation.
  - Accurate interception detection and token assignment.
  - Miscommunication token triggers.
  - 2-token win/loss conditions.

---

## Verification Plan

### Automated Tests
- Run `npm test` (Vitest) to execute all unit test suites for scoring, standard deviation math, state transitions, and Cipher token mechanics.
- Run `npm run build` to verify that TypeScript compiles without errors and the Vite static production bundle builds cleanly.

### Manual Multi-Client Verification
1. Start dev server with `npm run dev`.
2. Open Browser Tab 1: Create room as Host (or launch in TV Display mode). Observe Room Code & QR code.
3. Open Browser Tab 2: Join room as Player "Alice" (Clue Giver).
4. Open Browser Tab 3: Join room as Player "Bob" (Guesser).
5. Open Browser Tab 4: Join room as Player "Charlie" (Guesser).
6. Test Spectrum:
   - Alice sees secret target number and spectrum card; enters clue "Cupcake".
   - Bob and Charlie see the clue on their screens; adjust their radial dial and click "Lock In".
   - Confirm blind guessing or ghost needles behavior according to host toggle.
   - Reveal: Observe visor opening on TV display and phones; verify needles, consensus mean/std dev, and points awarded.
7. Test Cipher:
   - Switch room to Cipher mode. Assign teams.
   - Verify keywords are hidden from opposing team.
   - Enter clues, submit interception and decryption guesses, verify token tally updates.
