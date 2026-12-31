# Plan: Hybrid Model Split & Adaptive Thinking Fallback

## Brief Brainstorm
- **Goal:** Let the host cleanly compare models (e.g. `gemini-3.8-flash` vs `gemini-4-helium` vs `gemini-4-hydrogen` vs `bge-small` vs `chaos`), use different models for **guessing/fast turns** vs **clue-giving/drawing/vision**, and keep latency reliable with adaptive `thinkingLevel` defaults and step-down retry on timeout.
- **Constraints:**
  - Keep setup UI unbloated (1 optional override in `BotSettingsModal`, collapsible `<details>` in `AddBotModal`).
  - Gemini 3 & 4 REST API use `generationConfig.thinkingConfig.thinkingLevel` (`MINIMAL` | `LOW` | `MEDIUM` | `HIGH`), NOT `thinkingBudget` (which causes `400 INVALID_ARGUMENT` on Gemini 4).
  - Never log API keys; maintain safe fallbacks to Local/Chaos on total failure.
- **Risks & Mitigations:**
  - Some custom/older models may reject `thinkingLevel` → on HTTP `400` mentioning `thinking`, immediately retry once without `thinkingConfig`.
  - Heavy reasoning models (`carbon`, `neon`) may time out on high thinking → default them to `LOW`, and on timeout (`AbortError`) step down to the next lower thinking level (`HIGH → MEDIUM → LOW → MINIMAL → omitted`).
  - Existing bots & localStorage settings must remain backwards-compatible (`'auto'` thinking, creative model defaults to main model).
- **Acceptance Criteria:**
  - `gemini-4-helium` appears alongside existing Gemini 4/3.x presets in one shared list.
  - Default thinking level is lower for heavy models (`carbon`, `neon`, `argon`) and allows more thinking for faster models (`flash`, `flash-lite`, `hydrogen`, `helium`).
  - On timeout, `callGeminiJson` and `callGeminiVisionJson` step down `thinkingLevel` on retry.
  - Host can pick separate Guessing vs Creative (Clue/Drawing/Vision) models globally and optionally per-bot.
  - Existing tests + new thinking-fallback tests pass, `npm run build` and `npx cf deploy --dry-run` succeed.

## Steps
1. Create `src/services/geminiPresets.ts` with shared model presets (including `gemini-4-helium`), `isHeavyGeminiModel`, `getDefaultThinkingLevel`, `getNextLowerThinkingLevel`, and `ThinkingPreference` type.
2. Update `src/types/network.ts` (`botCreativeModel?`, `botThinkingLevel?` on `Player`) and `src/services/botService.ts` + `src/services/sketchBotService.ts` to apply `thinkingConfig.thinkingLevel`, adaptive timeouts (`12s` fast / `18s` creative), timeout step-down retry, and `400 thinking` graceful strip-and-retry.
3. Update `src/network/NetworkContext.tsx` to persist `geminiCreativeModel` & `geminiThinkingLevel`, pass them to `botService`/`sketchBotService` based on task kind (`guess` vs `clue/draw/vision`), and accept optional overrides in `addBot`.
4. Update `src/components/modals/BotSettingsModal.tsx` (Default/Guessing model, optional Clue & Vision model, compact Thinking dropdown) and `src/components/modals/AddBotModal.tsx` (shared presets including `gemini-4-helium` + collapsible per-task override section).
5. Add unit tests in `src/services/__tests__/botService.test.ts` covering heavy vs fast defaults, timeout step-down retry, and HTTP 400 `thinkingConfig` fallback; run `npm test`, `npm run build`, `npx cf deploy --dry-run`, commit & push.
