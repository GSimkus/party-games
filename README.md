# 🧠 Brainwave: WebRTC Party Game Platform

A zero-backend, statically hosted multiplayer party game web application running over peer-to-peer WebRTC (via PeerJS and STUN). Designed for group play under the same roof or within the same city, supporting both personal smartphone controllers and an optional "Jackbox-style" TV / Shared Screen display mode.

---

## 🎮 Included Games

### 1. 🎯 Spectrum (*Wavelength* / *Top Ten* inspired)
* **Mechanics**:
  * Rotating **Clue-Giver** secretly receives a target position ($0$ to $100$) and a spectrum prompt (e.g. *Plain vs. Fancy*, *Cold vs. Hot*, *Safe vs. Dangerous*).
  * Clue-Giver submits a short clue hint (e.g. *"Cupcake"* for 38 on Plain to Fancy).
  * **Guessers** dial their needle on an analog radial dial and lock in their guesses.
  * **Dramatic Reveal**: The secret target visor rotates open with sound effects!
* **Consensus & Accuracy Scoring**:
  * **Guesser Score**: Proximity to target ($100$ pts for Bullseye $\pm 2.5$, $75$ pts for Inner Ring, $40$ pts for Mid, $15$ pts for Outer Rim).
  * **Clue-Giver Score**: Evaluated on both accuracy (mean of guesses $\bar{g}$ compared to target $T$) and consensus tightness (penalized for high standard deviation $\sigma$ among players).

### 2. 🕵️‍♂️ Cipher (*Decrypto* inspired)
* **Mechanics**:
  * Two teams (**White Team** vs. **Black Team**).
  * Each team receives 4 secret base keywords (e.g. `1: Moon`, `2: Coffee`, `3: Library`, `4: Bicycle`). Keywords are strictly visible only to your own team members!
  * Each round, an **Encryptor** receives a 3-digit secret code permutation (e.g. `2 - 4 - 1`) and enters 3 public clues.
  * **Simultaneous Interception & Decryption**:
    * **Opponents**: Inspect past clues across rounds in their digital notebook and attempt to intercept the 3-digit code.
    * **Teammates**: Consult their secret keywords and decode the code.
  * **Tokens & Victory**:
    * Correct Intercept: **+1 Interception Token** (2 Interception tokens = **Win**).
    * Failed Decrypt: **+1 Miscommunication Token** (2 Miscommunication tokens = **Loss**).

---

## 📺 Play Modes

1. **📱 Phone Controller**:
   * Mobile-first responsive UI.
   * Fine-tune buttons and touch-drag dial.
   * Confidential data (secret numbers and keywords) stays strictly on your personal screen.
2. **📺 Jackbox-Style Shared TV Display**:
   * Open on a living room TV, Chromecast, or projector.
   * Prominent room code and large QR code in the lobby.
   * Giant animated radial dial, public clue cards, and round summary statistics.
   * Zero secret data shown on the TV.

---

## 🚀 Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Run test suites
npm test

# 3. Start local development server
npm run dev
```

Open `http://localhost:3000` in your browser. Open multiple browser tabs (or phone on same Wi-Fi) to test multiplayer interactions!

---

## 🌐 Free Static Deployment

Because Brainwave has **zero backend server requirements**, you can deploy it for free:

### GitHub Pages
1. Build the production bundle:
   ```bash
   npm run build
   ```
2. Deploy the `dist` directory to your `gh-pages` branch.

### Cloudflare Pages / Vercel / Netlify
* **Build Command**: `npm run build`
* **Output Directory**: `dist`
