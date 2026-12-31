# Design Specification: Brainwave (WebRTC Party Game Platform)

**Date**: 2026-09-19  
**Status**: Draft for User Review  
**Target Repository**: `GSimkus/party-games`

---

## 1. Executive Summary
**Brainwave** is a zero-backend, statically hosted multiplayer party game web application running over peer-to-peer WebRTC (via PeerJS and STUN). Designed for group play under the same roof or within the same city, it supports both personal smartphone controllers and an optional "shared-TV-style" TV / Shared Screen display mode.

The platform launches with two games:
1. **Spectrum**: Inspired by *Spectrum* and *numbered-scale*, featuring a tactile radial dial, secret target numbers (0–100), clue-giving, simultaneous guessing, and scoring based on accuracy and group consensus (mean and standard deviation).
2. **Cipher**: Inspired by *Cipher*, featuring two competing teams, 4 secret keywords, 3-digit encryption codes, public clue transmission, opponent interceptions, and miscommunication tokens.

---

## 2. System Architecture

### 2.1 Networking & P2P Topology
- **Zero-Server Static Deployment**: Pure client-side React + TypeScript + Tailwind bundle hosted on GitHub Pages, Cloudflare Pages, or Vercel.
- **Topology**: **Host-as-Hub Star Topology with Replicated State**.
  - **Room Creation**: The room creator (or TV display device) registers a deterministic Peer ID on the free public PeerJS cloud signaling server (`bw-<roomCode>`).
  - **Joining**: Clients open `https://<domain>/?room=<roomCode>` or scan a QR code. They establish a WebRTC Data Channel directly with the host.
  - **Single Peer Connection per Mobile Client**: Handheld phone clients only maintain 1 WebRTC connection (to the Host), preserving battery and avoiding mobile connection saturation.
  - **State Replication**: The Host broadcasts state diffs and snapshots. Every client holds a synchronized copy of the game state.
  - **Host Migration**: If the Host disconnects unexpectedly, the oldest active connected peer automatically claims the host role and resumes the game without loss of progress.

### 2.2 Client Roles & Playstyles
- **Player Mode (Phone / Personal Screen)**:
  - Responsive, touch-friendly UI.
  - Displays confidential private data (e.g., Clue-Giver's secret target number in Spectrum; a team's 4 secret keywords in Cipher).
  - Dial controls, clue input fields, and guessing buttons.
- **TV / Shared Screen Display Mode (shared-TV Style)**:
  - Non-player display client designed for a living room TV, projector, or laptop.
  - Displays room code and large QR code in the lobby.
  - Renders the public game stage: large animated radial dial, spectrum cards, clue banners, player lock-in indicators, countdown timers, and clue journals.
  - Never displays any private information, ensuring the TV can be watched by all players in the room.

---

## 3. Game 1: Spectrum (Spectrum / numbered-scale)

### 3.1 Mechanics & Flow
1. **Card & Target Draw**:
   - The rotating Clue-Giver secretly receives a target $T \in [0, 100]$ and a spectrum pair (e.g. Left: *"Plain"* vs. Right: *"Fancy"*).
   - Clue-Giver can optionally redraw the card once.
2. **Clue Submission**:
   - Clue-Giver enters a short clue (e.g., *"Cupcake"*) and submits.
   - The clue is broadcast to all players and displayed on the TV stage.
3. **Guessing Phase**:
   - Guessers rotate their needle on the radial dial to their guess $g_i$.
   - Guessing visibility is configurable:
     - **Blind Guessing (Default)**: Players see only their own needle; all guesses are revealed simultaneously to prevent anchoring bias.
     - **Live Ghost Needles**: Translucent colored needles show where other players are aiming in real time.
   - Guessers click **Lock In**. When all players are locked in (or timer expires), the phase transitions.
4. **Reveal & Scoring**:
   - The target visor swings open with sound effects, revealing the bullseye target zone and secret number $T$.
   - All player needles are rendered with player avatars and score callouts.
   - Points are tallied and the round summary is displayed.

### 3.2 Scoring Formulas & Playtest Config
All scoring thresholds are defined as constants in a configurable settings object:

* **Secret Target**: $T \in [0, 100]$
* **Player Guesses**: $g_1, g_2, \dots, g_n$
* **Group Mean**: $\bar{g} = \frac{1}{n} \sum_{i=1}^n g_i$
* **Standard Deviation**: $\sigma = \sqrt{\frac{1}{n} \sum_{i=1}^n (g_i - \bar{g})^2}$

#### Guesser Score (Individual Proximity):
$$\Delta_i = |g_i - T|$$
- **Bullseye** ($\Delta_i \le 2.5$): **100 pts** (4 points)
- **Inner Zone** ($\Delta_i \le 7.5$): **75 pts** (3 points)
- **Mid Zone** ($\Delta_i \le 15.0$): **40 pts** (2 points)
- **Outer Zone** ($\Delta_i \le 25.0$): **15 pts** (1 point)
- **Miss** ($\Delta_i > 25.0$): **0 pts**

#### Clue-Giver Score (Accuracy & Consensus Tightness):
The Clue-Giver earns points when the collective group average is accurate and player agreement is tight (low standard deviation):
$$\text{Accuracy} = \max\left(0, 100 - 2 \times |\bar{g} - T|\right)$$
$$\text{Consensus} = \max\left(0, 50 - 2 \times \sigma\right)$$
$$\text{Clue-Giver Score} = \text{round}\left(0.7 \times \text{Accuracy} + 0.6 \times \text{Consensus}\right)$$

---

## 4. Game 2: Cipher (Cipher inspired)

### 4.1 Mechanics & Flow
1. **Teams & Keywords**:
   - Players form two teams: **White Team** and **Black Team**.
   - Each team receives 4 secret base keywords in slots 1, 2, 3, 4 (e.g. `1: Moon`, `2: Coffee`, `3: Library`, `4: Bicycle`).
   - Secret keywords are visible strictly to members of that team.
2. **Encryption Phase**:
   - An active Encryptor on each team secretly receives a 3-digit code permutation (e.g. `2 - 4 - 1`).
   - The Encryptor enters 3 public clues (one per digit) into their device.
3. **Public Clue Broadcast**:
   - Clues are displayed on the TV stage and player screens.
4. **Interception & Decryption Phase**:
   - **Opponents (Interception)**: From Round 2 onward, opponents review their historical journal of past clues for slots 1–4 and submit an Interception Guess for the 3 digits.
   - **Teammates (Decryption)**: Teammates consult their 4 secret keywords and submit their Decryption Guess.
5. **Reveal & Scoring**:
   - The secret code is revealed.
   - If opponents intercepted correctly: **+1 Interception Token** (2 Interception tokens = **Win**).
   - If teammates failed their own code: **+1 Miscommunication Token** (2 Miscommunication tokens = **Loss**).
   - If 8 rounds pass without 2 tokens, the team with highest net score (Interceptions minus Miscommunications) wins.

### 4.2 Clue Journal & TV Display
- **TV Display**: Shows both teams' historical clue journals side by side:
  - Slot 1: [Clue R1, Clue R3, ...]
  - Slot 2: [Clue R1, ...]
  - Slot 3: [...]
  - Slot 4: [...]
- **Player Phone Notes**: Allows players to type scratchpad deductions about the opposing team's keywords directly beneath each slot.

---

## 5. User Interface & Audio Polish
- **Modern Party Game Aesthetic**: Deep vibrant theme (dark slate with neon indigo, teal, and coral accents), high readability for living room TVs and small mobile screens.
- **Web Audio FX**: Synthesized sound effects using the Web Audio API (zero external sound asset loading lag):
  - Dial tick clicks when rotating the needle.
  - Visor opening whoosh.
  - Revealing drumroll & high-score fanfare chimes.
  - Timer warning ticks.
- **Haptic Feedback**: Vibration API triggers on mobile devices when rotating past major ticks or locking in.

---

## 6. Implementation Architecture

### 6.1 Directory Structure
```
brainwave/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── types/
│   │   ├── network.ts         # Peer messages, lobby, connection states
│   │   ├── spectrum.ts        # Spectrum game state, actions, scoring
│   │   └── cipher.ts          # Cipher game state, teams, rounds, tokens
│   ├── network/
│   │   ├── peerService.ts     # PeerJS wrapper, STUN configs, room codes
│   │   └── networkContext.tsx # React provider for P2P connection & messaging
│   ├── games/
│   │   ├── spectrum/
│   │   │   ├── SpectrumGame.tsx
│   │   │   ├── RadialDial.tsx     # Canvas/SVG semi-circular gauge & visor
│   │   │   ├── SpectrumScoreboard.tsx
│   │   │   ├── spectrumDecks.ts   # 150+ curated spectrum cards
│   │   │   └── spectrumLogic.ts   # Reducer, scoring formulas, stddev
│   │   └── cipher/
│   │       ├── CipherGame.tsx
│   │       ├── CipherBoard.tsx
│   │       ├── CipherJournal.tsx
│   │       ├── cipherWordList.ts  # Secret keyword dictionary
│   │       └── cipherLogic.ts     # Reducer, code verification, tokens
│   ├── components/
│   │   ├── lobby/
│   │   │   ├── LobbyView.tsx
│   │   │   ├── PlayerCard.tsx
│   │   │   └── QRCodeModal.tsx
│   │   ├── display/
│   │   │   └── TvDisplayStage.tsx # TV / Spectator kiosk view
│   │   └── ui/
│   │       ├── Button.tsx
│   │       ├── AudioService.ts    # Web Audio API sound generator
│   │       └── Modal.tsx
│   └── docs/
│       └── brainstorm.md
```

---

## 7. Verification Plan
- **Automated Unit Tests (Vitest)**:
  - Math & Scoring: Verify Guesser proximity scoring, Clue-Giver mean & standard deviation calculations, edge cases (all identical guesses, wide spread, targets at 0 and 100).
  - Cipher Logic: Verify 3-digit code validation, Interception token conditions, Miscommunication token conditions, and win/loss evaluations.
  - Reducer State Machines: Test state transitions for both games across all phases.
- **Multi-Client Verification**:
  - Launch Vite dev server.
  - Connect 3+ browser sessions (e.g. Host/TV display, Clue-Giver mobile view, Guesser mobile view).
  - Verify room discovery, peer connection, clue transmission, dial interaction, lock-in synchronization, and visor reveal.
