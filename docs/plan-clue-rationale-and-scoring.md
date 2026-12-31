# Brainstorm & Implementation Plan: Clue-Giver Rationale & Proximity + Consensus Scoring

## 1. Goal
1. **Clue-Giver Rationale**:
   - Allow Gemini Bot, Chaos Bot ("Rando"), and human clue-givers to provide their rationale/excuse when giving a clue.
   - Keep the rationale secret during the `GUESSING` phase (so the secret target is not spoiled).
   - Display the clue-giver's rationale during the `REVEAL` and `ROUND_SUMMARY` phases in both the player mobile/web view (`SpectrumGame.tsx`) and the TV display stage (`TvDisplayStage.tsx`).
2. **Simplified Gemini Prompts**:
   - For generate clue:
     `You are giving a clue in the game Spectrum. On a scale from ${poles.left} (0) to ${poles.right} (100), You need to name a clue that will make the players guess your secret number: ${target}.`
   - For guess:
     `You are playing Spectrum. The clue was "${clue}", give that a rating from 0 to 100, where 0 is ${poles.left} and 100 is ${poles.right}`
3. **Proximity + Consensus Scoring Overhaul**:
   - Eliminate the previous flaw where tight clustering far from the target rewarded low-drift even when wildly wrong.
   - Award a **small score for each player in proximity** to the target.
   - Award an **additional large score for player consensus**, which is strictly gated and scaled by proximity to the target (yielding 0 points if the consensus is wildly wrong).

---

## 2. Brainstorm & Analysis

### A. Clue-Giver Rationale & Simplified Prompts
- **Gemini Bot Prompting**:
  - Clue generation:
    ```
    You are giving a clue in the game Spectrum. On a scale from ${poles.left} (0) to ${poles.right} (100), you need to name a clue that will make the players guess your secret number: ${target}.

    Provide a single word or short 2-3 word concept.
    Respond with JSON:
    {
      "clue": "<short clue>",
      "reasoning": "<1 sentence why>"
    }
    ```
  - Guessing:
    ```
    You are playing Spectrum. The clue was "${clue}", give that a rating from 0 to 100, where 0 is ${poles.left} and 100 is ${poles.right}.

    Respond with JSON in this schema:
    {
      "guess": <number between 0 and 100>,
      "reasoning": "<a concise 1-sentence explanation of why you chose this number>"
    }
    ```
- **Chaos Bot ("Rando")**: Add a collection of humorous deadpan excuses (`CHAOS_CLUE_EXCUSES`, e.g. *"I pointed blindly at a dictionary"*, *"The spirits whispered this into my cooling fan"*, *"Maximum entropy clue generation activated"*).
- **Human Clue-Giver**: Provide an optional rationale field when submitting a clue in `SpectrumGame.tsx`.
- **Game State & Reducer**:
  - `SpectrumAction`: `{ type: 'SUBMIT_CLUE'; clue: string; reasoning?: string }`
  - `SpectrumGameState`: add `clueReasoning?: string`
  - `SpectrumRoundScore`: add `clueReasoning?: string`
- **Display**:
  - `SpectrumGame.tsx`: Add a thought bubble under Clue-Giver in `REVEAL` / `ROUND_SUMMARY` points breakdown.
  - `TvDisplayStage.tsx`: Show Clue-Giver thought bubble on the TV screen during `REVEAL`.

### B. Proximity + Consensus Scoring
- **The Problem**:
  Previously, `calculateClueGiverScore` calculated `consensusBonus = Math.max(0, Math.round(MAX_CONSENSUS - stdDev * 2))`.
  If target = 80 and all players guessed 20 ($stdDev = 0$), they received max consensus bonus (50 pts), rewarding bad clues simply because everyone agreed on the wrong spot.
- **The Solution**:
  1. **Individual Proximity Score**:
     - Guesser proximity tiers:
       - Bullseye ($|guess - target| \le 2.5$): **30 pts**
       - Inner ($|guess - target| \le 7.5$): **20 pts**
       - Mid ($|guess - target| \le 15.0$): **10 pts**
       - Outer ($|guess - target| \le 25.0$): **5 pts**
       - Miss ($> 25.0$): **0 pts**
     - Clue-Giver proximity component:
       - Receives small proximity points for every guesser guided into proximity (Bullseye: 20 pts, Inner: 15 pts, Mid: 10 pts, Outer: 5 pts).
  2. **Additional Large Consensus Score**:
     - Max consensus bonus: **70 pts** (allowing a perfect guesser to earn $30 + 70 = 100$ pts).
     - Gated by proximity to target:
       - $meanDiff = |meanGuess - target|$
       - If $meanDiff > 25.0$, $proximityMultiplier = 0$ (**Zero consensus score if wildly wrong!**)
       - If $meanDiff \le 25.0$, $proximityMultiplier = 1 - (meanDiff / 25.0)$
       - $tightnessMultiplier = \max(0, 1 - (stdDev / 20.0))$
       - $consensusBonus = \text{round}(70 \times proximityMultiplier \times tightnessMultiplier)$
     - Awarded to guessers and to the clue-giver when consensus is achieved near the target.

---

## 3. Step-by-Step Implementation Plan

1. **Update Types (`src/types/spectrum.ts`)**:
   - Add `clueReasoning?: string` to `SpectrumGameState` and `SpectrumRoundScore`.
   - Add `consensusBonus?: number` and `proximityPoints?: Record<string, number>` to `SpectrumRoundScore`.
   - Update `SpectrumAction['SUBMIT_CLUE']` to `{ type: 'SUBMIT_CLUE'; clue: string; reasoning?: string }`.
2. **Update Spectrum Logic & Scoring (`src/games/spectrum/spectrumLogic.ts`)**:
   - Re-tune `SPECTRUM_CONFIG` with the proximity + consensus formulas.
   - Update `calculateGuesserScore`, `calculateClueGiverScore`, and `evaluateRoundScores`.
   - Ensure zero consensus bonus when $meanDiff > 25$.
3. **Update Bot Service (`src/services/botService.ts`)**:
   - Update prompt templates for clue generation and guessing according to user requirements.
   - Add `CHAOS_CLUE_EXCUSES` and select a random excuse for Chaos Bot clues.
   - Return `{ clue, reasoning }` consistently.
4. **Update Network State (`src/network/NetworkContext.tsx`)**:
   - Preserve `reasoning` in `SUBMIT_CLUE` reducer.
   - Pass `clueResult.reasoning` in bot clue dispatch.
5. **Update UI Components**:
   - `SpectrumGame.tsx`:
     - Add optional rationale input for human clue-givers.
     - Display Clue-Giver's rationale thought bubble during `REVEAL`.
     - Show consensus bonus breakdown in score summary.
   - `TvDisplayStage.tsx`:
     - Display Clue-Giver's rationale on the TV display during `REVEAL`.
6. **Update Tests (`spectrumLogic.test.ts` & `botService.test.ts`)**:
   - Test that wildly wrong tight guesses earn 0 consensus bonus.
   - Test proximity points + accurate consensus points.
   - Test clue-giver rationale propagation.

---

## 4. Verification Plan
- `npm test`: Verify all unit tests pass.
- `npm run build`: Verify TypeScript compilation with zero errors.
