# Brainstorm: Brainwave (Spectrum / numbered-scale WebRTC Game)

## 1. Goal
Develop a static, zero-server-cost multiplayer web application inspired by social spectrum games like *Spectrum* and *numbered-scale*. Players connect via WebRTC (e.g. PeerJS using free public signaling/STUN or serverless signaling) directly from their browsers, create or join lobbies via room codes/links, and synchronize game state in real time.

## 2. Platform Architecture: Multi-Game P2P Suite
The app is architected as a modular, static party-game suite with a shared P2P networking and lobby layer, supporting multiple games:
1. **Spectrum (Spectrum / numbered-scale inspired)**: Dial-based spectrum guessing game with rotating clue-givers, customizable spectra, and standard-deviation/consensus scoring.
2. **Cipher (Cipher inspired)**: Two-team codebreaking game where encryptors give clues for 3-digit number codes based on 4 team secret keywords, while opponents attempt to intercept and deduce the secret keywords.
3. **Extensible Game Interface**: Easy addition of future party games (e.g. image-clue/Spectrum-style prompts, trivia, drawing) on top of the same P2P room infrastructure.

## 3. Game 1 Mechanics: Spectrum (Spectrum / numbered-scale)
- **Roles & Turns**: Rotating "Clue-Giver" vs. "Guessers" (Free-For-All with individual leaderboards or Team vs Team).
- **Target Generation**: Secret random number (1–100) and spectrum prompt (e.g. "Plain to Fancy").
- **Clue Submission**: Clue-giver submits clue (e.g. "Cupcake" for 38).
- **Guessing Phase**: Guessers dial their positions (blind simultaneous or live ghost needles).
- **Reveal & Scoring**:
  - Clue-Giver Score = Proximity to target + Consensus tightness bonus (low standard deviation).
  - Guesser Score = Proximity of guess to target (+ bonus for consensus alignment).

## 4. Game 2 Mechanics: Cipher (Cipher inspired)
- **Teams**: Two competing teams (e.g., White Team vs. Black Team).
- **Keywords**: Each team is assigned 4 secret base keywords (visible only to their own team members, e.g., 1: Moon, 2: Coffee, 3: Library, 4: Bicycle).
- **Code Transmission**: Each round, an active Encryptor receives a secret 3-digit code (e.g. 2-4-1) and writes 3 public clues (e.g. "Caffeine", "Two wheels", "Night").
- **Decryption & Interception**:
  - Opponents try to intercept and guess the 3-digit code based on past clues.
  - Teammates try to decipher the 3-digit code.
- **Scoring & Tokens**:
  - Interception Token (award 1 if opponent code correctly intercepted; 2 tokens to win).
  - Miscommunication Token (penalty 1 if teammates fail their own code; 2 tokens to lose).

## 5. Constraints
- **Zero Backend Cost / Static Hosting**: Must run entirely as a client-side bundle (HTML/CSS/JS) deployable to GitHub Pages, Cloudflare Pages, Netlify, or Vercel.
- **NAT / Firewall Traversal**: WebRTC P2P connections can occasionally fail under symmetric NATs without TURN servers. Fallback or clear connection diagnostics must be provided.
- **State Synchronization**: Without an authoritative central server, peer topology must be chosen:
  - Host-authoritative star topology (Host acts as room server, broadcasts state).
  - Or full mesh topology (every peer connects to all peers).
  - Host migration / resilience if the host disconnects.
- **Mobile First**: Game is often played at parties with phones as controllers or around a shared screen.

## 6. Risks & Mitigations
- **Signaling Reliability**: Free public PeerJS cloud servers (`0.peerjs.com`) can have rate limits or occasional downtime.
  - *Mitigation*: Support configurable PeerJS server / QR code / direct link, robust reconnect logic, or alternative public signaling relays (or MQTT/WebRTC brokers).
- **Host Dropping**: If Host-authoritative star is used and host leaves, room state could be lost.
  - *Mitigation*: State replication where all peers keep a copy of the state log, enabling dynamic host election/migration.
- **Cheating / Secret Leaks**: Clue-giver's secret number must not be broadcast over the wire to guessers before the reveal.
  - *Mitigation*: Target is either kept locally on the Clue-Giver's client (or hashed/committed with a salt) until the reveal phase.

## 7. Acceptance Criteria
- Seamless room creation with a short alphanumeric room code and shareable URL (with QR code).
- Real-time lobby where players choose names and avatars/colors, see connection status and ping.
- Rich library of curated spectrum cards / prompts, plus ability to add custom prompts.
- Interactive, tactile dial / spectrum UI for guessers and clue giver.
- Accurate scoring formulas (clue-giver standard deviation & accuracy, guesser individual & consensus).
- Cipher (Cipher) game mode with secret keywords, round clues, intercept/miscommunication token tracking.
- Disconnection / reconnection resilience and graceful handling of dropped players.
- Fully static bundle ready for GitHub Pages / Cloudflare Pages.

## 8. Negative-Space Considerations (What we are NOT doing initially)
- Not building a custom Node/Go backend server with database storage (must remain purely static client-side).
- Not requiring user accounts, passwords, or authentication.
- Not requiring persistent user career statistics across days/devices.
