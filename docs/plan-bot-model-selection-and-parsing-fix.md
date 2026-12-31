# Brainstorm & Implementation Plan: Gemini 3 Flash Preview Default, Per-Bot Model Selection & Robust Response Parsing

## 1. Goal
1. **Default Model**: Update default Gemini model to `gemini-3-flash-preview` across the entire platform.
2. **Robust Gemini Parsing (Fix 50-Locking Bug)**:
   - Identify and fix why LLM guesses were locking to 50.
   - Support thinking models (Gemini 2.0/2.5/3.0 flash/pro with multiple content parts).
   - Cleanly handle markdown fences (````json ... ````), alternative key names (`rating`, `score`, `guess`), and numeric strings (`"75%"`).
   - Prevent `0 || 50` bug where a valid guess of `0` falsely fell back to `50`.
3. **Per-Bot Model Selection & Character AIs (System Prompts)**:
   - Allow each added Gemini Bot to specify its own model and optional system prompt/persona (e.g. pirate, detective, sci-fi computer).
   - Display bot model badges in the lobby and pass bot-specific model and system prompt during clue/guess calls.

---

## 2. Root Cause Analysis of 50-Locking Bug

### A. The `0 || 50` Falsy Bug
In JavaScript:
```ts
const clampedGuess = Math.max(0, Math.min(100, Math.round(Number(result.guess) || 50)));
```
When `result.guess` is `0`, `Number(0)` is `0`. Because `0` is falsy, `0 || 50` resolves to `50`! Any zero guess was turned into 50.

### B. Prompt Phrasing vs Schema Mismatch
The prompt instructed:
`The clue was "${clue}", give that a rating from 0 to 100...`
Gemini frequently responds with keys matching the prompt verbs, e.g. `{"rating": 75}` instead of `{"guess": 75}`.
`result.guess` is `undefined`, `Number(undefined)` is `NaN`, and `NaN || 50` is `50`!

### C. Thinking Models & Markdown Fences in `callGeminiJson`
- Modern Gemini models (Gemini 2.0 Flash, 2.5 Pro, 3 Flash Preview) can return multiple parts where part 0 contains thinking (`{ thought: true, text: ... }`) and part 1 contains the text. Reading only `parts[0]` causes `JSON.parse` to fail on thoughts.
- When `JSON.parse` failed, it threw an error and fell back to Chaos Bot, which prior to the recent fix was also locked to 50.

---

## 3. Technical Solution

### A. Robust Gemini Response Parser (`src/services/botService.ts`)
1. In `callGeminiJson`:
   - Iterate `parts` to extract the non-thought text part (or join all non-thought parts).
   - Strip markdown code blocks: `replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')`.
   - Fall back to extracting substring from first `{` to last `}`.
2. In `generateSpectrumGuess`:
   - Inspect multiple candidate keys: `result.guess ?? result.rating ?? result.score ?? result.value ?? result.number`.
   - Handle string formats with regex: extract numeric substring `/-?\d+(?:\.\d+)?/`.
   - Handle genuine `0` without falsy coercion:
     `const num = !isNaN(parsedVal) ? parsedVal : fallback;`
   - If JSON parsing completely fails, regex-scan `rawText` for `"guess":\s*(\d+)` or `"rating":\s*(\d+)`.

### B. Default Model Update
- Change all fallback default models from `gemini-2.5-flash` to `gemini-3-flash-preview`.
- Update preset list in `BotSettingsModal.tsx`.

### C. Per-Bot Model & System Prompt (Character AI)
1. In `Player` interface (`src/types/network.ts`):
   - Add `botModel?: string;`
   - Add `systemPrompt?: string;`
2. In `NetworkContext.tsx`:
   - Update `addBot(type, team, model, systemPrompt, name)`.
   - In clue/guess dispatch, pass `bot.botModel || hostStateRef.current.model || 'gemini-3-flash-preview'` and `bot.systemPrompt`.
3. In `botService.ts`:
   - In `callGeminiJson`, pass `systemInstruction: { parts: [{ text: systemPrompt }] }` if provided.
4. In `LobbyView.tsx`:
   - Add a modal or popover for "Add Gemini Bot" with model selection (using queried/preset models) and optional persona system prompt.
   - Show model badge in player list for bot players.

---

## 4. Verification Plan
- Unit tests:
  - Verify parsing of `{ guess: 0 }` yields `0` (not 50).
  - Verify parsing of `{ rating: "75%" }` yields `75`.
  - Verify parsing of markdown-wrapped JSON ````json\n{"guess": 80}\n````.
  - Verify thinking-part extraction.
  - Verify custom model and system prompt are sent.
- Build test: `npm run build`.
- Vitest suite: `npm test`.
