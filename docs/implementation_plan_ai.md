# Implementation Plan: AI Bot (Gemini LLM) & Chaos Bot ("Rando")

Integrate bot players into Brainwave supporting two distinct modes: **Gemini LLM** (thoughtful semantic reasoning via free-tier Gemini API) and **Chaos Bot** (inspired by Cards Against Humanity's *Rando Cardrissian*, playing on pure blind luck with deadpan excuses).

## User Review Required

> [!IMPORTANT]
> - **Dual Bot Types**:
>   1. **🤖 Gemini**: Real LLM calling `gemini-1.5-flash` using a free Google AI Studio key saved in the Host's browser storage.
>   2. **🎲 Chaos Bot**: Zero-credential offline bot that makes blind guesses with funny excuses (*"I threw a virtual dart at the screen"*, *"Pure vibes."*).
> - **Host Drop Transition**: If the host with the Gemini key drops, the bot cleanly falls back to Chaos Bot so the game never stalls or crashes.
> - **Security (Rule 3)**: API keys are stored only in the Host's `localStorage` and are never broadcast over WebRTC.

## Proposed Changes

### Bot Engine & Service

#### [NEW] [src/services/botService.ts](../src/services/botService.ts)
- Gemini API REST client with 10s timeout, structured JSON responses, and exponential backoff retry.
- Chaos Bot randomizer with 25+ deadpan excuses.
- `generateBotGuess(botType, poles, clue, apiKey?)`: Returns `{ guess: number, reasoning: string }`.
- `generateBotClue(botType, poles, target, apiKey?)`: Returns `{ clue: string }`.

---

### Network & State Integration

#### [MODIFY] [src/types/network.ts](../src/types/network.ts)
- Add `isBot?: boolean` and `botType?: 'gemini' | 'chaos'` to `Player`.

#### [MODIFY] [src/types/spectrum.ts](../src/types/spectrum.ts)
- Add optional `reasoning?: string` to `PlayerGuess` and `SpectrumRoundScore`.

#### [MODIFY] [src/network/NetworkContext.tsx](../src/network/NetworkContext.tsx)
- Add `addBot(type: 'gemini' | 'chaos')` and `removeBot(id: string)` helpers.
- Host-side bot driver: Watches phase changes and automatically triggers bot turns after realistic thinking pauses (1–2s).
- API key management (`getGeminiApiKey`, `setGeminiApiKey`).

---

### UI & Modal

#### [NEW] [src/components/modals/BotSettingsModal.tsx](../src/components/modals/BotSettingsModal.tsx)
- Modal to input/test free Gemini API key and toggle bot personalities.

#### [MODIFY] [src/components/lobby/LobbyView.tsx](../src/components/lobby/LobbyView.tsx)
- Add buttons for Host:
  - `+ Add Gemini 🤖` (requires API key, or prompts to add one)
  - `+ Add Chaos Bot 🎲` (instant, zero setup)

#### [MODIFY] [src/games/spectrum/SpectrumGame.tsx](../src/games/spectrum/SpectrumGame.tsx)
- Display thought bubbles for bots during the Reveal phase so players can see Gemini's actual reasoning or Chaos Bot's ridiculous excuse!

---

### Automated Tests

#### [NEW] [src/services/__tests__/botService.test.ts](../src/services/__tests__/botService.test.ts)
- Unit tests verifying:
  - Chaos Bot generates valid guesses within $[0, 100]$ and attaches fun rationales.
  - Gemini prompt construction and JSON response parser.
  - Safe error recovery and fallback.

---

## Verification Plan

### Automated Tests
- Run `npm test` to verify that all bot tests and existing game tests pass.
- Run `npm run build` to confirm clean TypeScript compilation.

### Manual Verification
1. Open `http://localhost:3000`.
2. Click "Create New Room".
3. In the Lobby, click `+ Add Chaos Bot 🎲`. Observe `🎲 Rando (Chaos Bot)` in the player list.
4. Launch Spectrum with 1 human + 1 Chaos Bot.
5. Submit clue "Cupcake".
6. Observe Chaos Bot lock in its guess after 1.5s.
7. Trigger Reveal: Observe Chaos Bot's needle and read its deadpan quote!
8. Open AI Settings, input Gemini API key, add `🤖 Gemini`, and observe Gemini's nuanced reasoning.
