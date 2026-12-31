# Plan: Gemini 3.7 Flash Model Option & Clue-Giver Prompt Overhaul

## 1. Brainstorm & Analysis

### Goal
1. Offer `gemini-3.7-flash` as a selectable model option in the UI model presets.
2. Update the Gemini Clue-Giver prompt in `botService.ts` to enforce:
   - "Do not use either pole word, or any synonyms, in your clue."
   - Clue length of 2–5 words (up from 2–3).
   - Noun phrase constraint (must be a noun, not an abstract description, and fairly specific).
   - Concrete examples:
     - Example 1: On a scale from "Scary" to "Pleasant", you are encouraged to offer "A Shark", or "A Purring Kitten", whereas a bad clue might be "Something that makes a knocking noise at night", or "Someone who hugs you".
     - Example 2: On a scale from "Snack" to "Meal", you are encouraged to offer something like "A handful of loose pumpkin seeds", or "Roast turkey with mashed potatoes" and discouraged from offering "Something quick", or "Something that fills you up".
3. Align human player guidance and placeholder in `SpectrumGame.tsx` with the 2–5 word noun phrase rules and refined examples.

### Constraints
- Never log secrets or API keys.
- Preserve fallback to Chaos Bot clues if the LLM fails or no API key is set.
- Maintain existing JSON schema `{ clue: string, reasoning: string }` so all UI consumers continue to function without schema regressions.
- Maintain 100% test pass rate in Vitest.

### Risks & Mitigations
- **Risk**: Over-constraining prompt might make small models fail to produce valid JSON.
  - **Mitigation**: Schema remains concise and strict (`{ "clue": "...", "reasoning": "..." }`). Our tested JSON cleaner and fallback ensure resiliency.
- **Risk**: Gemini 3.7 Flash availability varies across free/paid tiers or experimental releases.
  - **Mitigation**: Users can still choose other models or query dynamically via "Query Available Models" button if their API key has specific access.

### Acceptance Criteria
1. `gemini-3.7-flash` is listed in presets in both `BotSettingsModal.tsx` and `AddBotModal.tsx`.
2. `generateSpectrumClue` prompt in `botService.ts` contains the exact rules, constraints, word count (2–5 words), noun phrase directive, and both shark/turkey dinner examples.
3. `SpectrumGame.tsx` displays updated guidance for human clue-givers ("2-5 word noun phrase", no pole words/synonyms) and updated placeholder ("e.g. A Shark, A Turkey Dinner...").
4. Tests in `botService.test.ts` verify the prompt and clue generation behavior.
5. All tests pass (`npm test`) and build succeeds (`npm run build`).

### Negative-Space Considerations
- Do not change guesser prompts or scoring logic (proximity and consensus scoring are already finalized and verified).
- Do not alter the JSON output structure for clue generation.

---

## 2. Step-by-Step Implementation Plan

### Step 1: Update Model Presets
- Edit `src/components/modals/BotSettingsModal.tsx`: Add `{ id: 'gemini-3.7-flash', displayName: 'Gemini 3.7 Flash' }` to `DEFAULT_PRESET_MODELS`.
- Edit `src/components/modals/AddBotModal.tsx`: Add `{ id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash' }` to `MODEL_PRESETS`.

### Step 2: Overhaul Clue-Giver Prompt in `src/services/botService.ts`
- Update `generateSpectrumClue`:
  ```ts
  const prompt = `You are giving a clue in the game Spectrum. On a scale from ${poles.left} (0) to ${poles.right} (100), you need to name a clue that will make the players guess your secret number: ${target}.

Rules:
- Do not use either pole word ("${poles.left}" or "${poles.right}"), or any synonyms, in your clue.
- The clue should be 2 to 5 words.
- The clue should be a noun, not a description, and should be fairly specific.
- Example 1: On a scale from "Scary" to "Pleasant", a good clue might be "A Shark", whereas a bad clue might be "Something that makes a knocking noise at night".
- Example 2: On a scale from "Snack" to "Meal", you are encouraged to offer something like "A turkey dinner" and discouraged from offering "Something that fills you up".

Respond with JSON in this schema:
{
  "clue": "<noun clue, 2-5 words>",
  "reasoning": "<a concise 1-sentence explanation of why you chose this clue for target ${target}>"
}`;
  ```

### Step 3: Align Human Clue-Giver Guidance in `src/games/spectrum/SpectrumGame.tsx`
- Update text and placeholder so human players also benefit from the clear 2–5 word noun phrase instructions.

### Step 4: Add Unit Tests in `src/services/__tests__/botService.test.ts`
- Add test verifying `generateSpectrumClue` passes the prompt with the negative constraints, 2-5 words, and examples, and parses valid output.

### Step 5: Verification & Traceability
- Run `npm test` and `npm run build`.
- Update `docs/walkthrough.md`.
