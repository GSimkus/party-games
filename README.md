# Simkus Games — Peer-to-Peer Party Game Suite

A zero-backend, statically hosted multiplayer party game web app running over peer-to-peer WebRTC (via PeerJS and STUN). Supports personal smartphone controllers (with phone-only playtesting), host wake lock, free on-device Local AI (`bge-small-en-v1.5`), optional BYOK Gemini 4 bots, and a living-room TV / shared-screen display mode.

---

## Included Games

### 1. Spectrum *(analog dial party game)*
- Rotating **Clue-Giver** sees a secret target (`0–100`) on a two-pole prompt (e.g. *Plain vs. Fancy*) and gives a concise clue.
- **Guessers** turn the radial dial and lock in before the visor swings open.
- Includes cumulative standings and optional blind guessing.

### 2. Cipher *(4-keyword code deduction)*
- Two teams (**White** vs. **Black**), each with 4 secret base keywords.
- Rotating **Encryptor** gives 3 ordered clues for a secret 3-digit code; teammates decrypt while opponents try to intercept using past clue logs.
- Manila dossier and Dark Desk themes, plus thumb-friendly mobile folder tabs.

### 3. Pass the Picture *(with Doodle-Lie Finale)*
- **Pass the Picture + Doodle-Lie** *(default)*: auto-dealt prompt → draw → caption → draw → fake-title bluff → vote → animated chain reveal.
- **Pass the Picture (Classic)**: pure pass-and-draw chain reveal.
- **Doodle-Lie (Quick Play)**: fast one-turn sketch + bluff + vote round.
- Canvas supports 7 boardgame-ink colors, 3 pen sizes, Eraser, Undo, Clear, and animated stroke-by-stroke replay.

---

## AI & Bot Options
- **Guess Goblin (Chaos):** Instant zero-key fallback bot with random answers and excuses (also powers the **`Answer for me`** and Host **`Chaos-fill waiting`** buttons).
- **Local AI (`bge-small-en-v1.5`):** Free, ~33 MB lazy-loaded on-device model cached once in the host browser for guessing, dynamic clue-picking, and procedural vector doodles.
- **Gemini 4 (BYOK):** Optional API key stored **only in your browser's `localStorage`** (`bw_gemini_api_key`). Supports separate **Default / Guessing** vs. **Clue / Drawing / Vision** models, adaptive `thinkingLevel` defaults, and automatic step-down retry on timeout.

---

## Local Development

```bash
npm install
npm test
npm run dev
```

---

## Deployment (Cloudflare Workers Static Assets)

Built with Vite 7 and `@cloudflare/vite-plugin` using `cloudflare.config.ts`:

```bash
npm run build
npx cf deploy --dry-run
```

---

## Brand, Attribution & License

- **Branding Separation:** Display branding lives solely in [`src/config/brand.ts`](src/config/brand.ts) (`BRAND`), decoupled from functional/network constants (`APP_PROTOCOL`).
- **Inspired By / Non-Affiliation:** These are original digital implementations inspired by classic tabletop and parlor game genres (analog spectrum guessing, keyword code deduction, pass-and-draw chains, and bluff-and-vote captioning). This project is not affiliated with, sponsored by, or endorsed by any commercial board-game publisher.
- **Code License:** Licensed under the **[PolyForm Noncommercial License 1.0.0](LICENSE)** (personal, educational, and noncommercial use permitted; commercial rights reserved by the author). The **`Simkus Games`** name and custom prompt/card content remain separate from the software license.
