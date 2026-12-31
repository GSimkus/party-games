# Brainstorm: Bot Players (Gemini LLM & Chaos Bot)

## 1. Goal
Add optional bot players to Brainwave that can fill out lobbies, allow solo testing, and provide entertainment:
1. **🤖 Gemini (LLM Mode)**: When an API key is provided, Gemini acts as a thoughtful player—analyzing the nuances of human clues, picking a considered dial point, and providing an entertaining 1-sentence rationale on reveal.
2. **🎲 Chaos Bot ("Rando")**: Inspired by *Cards Against Humanity's* "Rando Cardrissian"—a blind luck bot that picks random points with hilarious, deadpan excuses (e.g. *"I spun around three times and pressed the screen"*, *"Pure vibes."*, *"I threw a virtual dart at the wall."*).

## 2. Constraints & Security
- **No Complex NLP Heuristics**: Gemini handles genuine semantic understanding; Chaos Bot handles zero-credential/offline play. Zero brittle pseudo-NLP bloat.
- **Security (Rule 3)**: API keys are strictly kept in the Host's `localStorage` and never transmitted over WebRTC.
- **Host Drop Resilience**: If the Host drops, the bot gracefully devolves into **Chaos Bot** with a humorous banner: *"Host migrated! The bot has reverted to pure Chaos Mode 🎲"*.

## 3. Play Styles in Spectrum
- **Gemini Guesser**:
  - Sends clue + poles to Gemini (`gemini-1.5-flash` / `gemini-2.5-flash`).
  - Receives `{ "guess": 38, "reasoning": "Cupcakes have fancy frosting, but are still everyday baked goods compared to a wedding cake." }`.
- **Chaos Bot Guesser**:
  - Generates a random guess (with slight weighting toward center/variance).
  - Selects a random funny rationale from a list of 20+ absurd lines.
- **Reveal Phase**:
  - Shows bot needle with a thought bubble quote in the round summary!

## 4. Acceptance Criteria
- Host can add "🤖 Gemini" or "🎲 Chaos Bot" from the lobby.
- AI Settings modal allows saving a free Gemini API key (or testing with Chaos Bot).
- Bots participate in turn order, lock in after a short human-like delay, and show their reasoning on reveal.
- Vitest unit tests verify bot guess generation, prompt schemas, and bounds clamping.
