# Simkus Games — Backlog & Deferred Ideas

A lightweight tracker for parked features and future experiments.

## Deferred
- **Local Vision Guessing (`Xenova/clip-vit-base-patch32`, `q8`):** Deferred — ~150–170 MB lazy download, 250–400 MB RAM, weaker on rough finger doodles and zany/narrative prompts than Gemini 4 Vision. Revisit only as an opt-in desktop-host experiment.
- **Other AI Lab BYOK Adapters (OpenAI / Anthropic / OpenRouter):** Deferred — keep BYOK focused on Gemini 4 + free Local AI (`bge-small`) + Guess Goblin until requested.
- **Server-Side AI Credit Proxy / Accounts / Payments:** Deferred — only needed if launching publicly as a monetized service. Requires server-side key management, rate limits, billing, and Google Gemini API ToS review.
- **Cipher Single Rotating Guesser + Secret Same-Team Chat Thread:** Deferred — replace multi-guesser majority vote for decryption with a single designated guesser rotating per turn, paired with a private same-team text chat thread used during both **Interception** and **Decryption** so teammates can discuss secretly. On-team bots can also post their suggested guess + rationale into the thread, while the designated human guesser makes the final entry.

## Future Ideas (V2)
- **Standalone `Doodle-Lie` 4th Lobby Box:** Break out `doodle_lie` quick-play mode onto its own lobby card sharing the same `sketchLogic` engine.
- **Pass the Picture / Doodle-Lie Scoring Tuning:** Separate scoring curves once playtesting settles on what feels fairest.
- **Player-Submitted Starting Prompts:** Let players type custom starting prompts before Step 0 instead of always auto-dealing from `SKETCH_PROMPTS`.
- **QR Code Auto-Join:** Optionally skip the 1-tap `Join` screen when `?room=` is present and the player already has a saved nickname in `localStorage`.
- **Semantic Doodle Matching via `bge-small`:** Match synonyms (e.g. *fedora*, *sombrero* → `hat`) using the already-loaded embedding model instead of pure keyword matching.
- **Surface Gemini Fallback Badge:** Show a subtle UI indicator on a turn when a Gemini bot fell back to Local AI or Guess Goblin (e.g. timeout or invalid key).
- **Clear API Key with `removeItem`:** Use `localStorage.removeItem` instead of setting `""` when clearing the key in `BotSettingsModal`.
- **Clean up remaining test label:** Rename `describe('Cipher (Cipher) Game Logic', ...)` in `src/games/cipher/__tests__/cipherLogic.test.ts` and remove superseded `docs/plan-needle3-local-bot.md` if no longer needed.
