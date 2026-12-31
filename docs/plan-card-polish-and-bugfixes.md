# Brainstorm & Plan: Card Deck Polish & Bug Fixes

## 1. Goal & Identified Issues
1. **Bug: Chaos Bot always rolling 50**:
   - *Root cause*: In `NetworkContext.tsx`, the bot auto-lock effect dispatched `LOCK_IN_GUESS` without passing `guess: guessResult.guess`. In the reducer, `action.guess` was undefined, falling back to `current.guesses[bot.id]?.guess ?? 50`, resulting in a permanent 50.
   - *Fix*: Update `SpectrumAction` for `LOCK_IN_GUESS` to accept `guess?: number`, use `action.guess ?? existingGuess ?? 50`, and improve `generateChaosGuess()` to produce a wide, natural random spread across $[5, 95]$.
2. **Card Deck Overhaul (Wavelength Style)**:
   - *Issue*: Current prompts are overly wordy or orthogonal (e.g., "Looks illegal, is legal", "Easy to learn vs Hard to master", "Ugly cute vs Majestic").
   - *Fix*: Overhaul `DEFAULT_SPECTRUM_CARDS` with concise, punchy spectrum pairs true to *Wavelength*:
     - Simple direct opposites: "Legal" vs "Illegal", "Forgivable" vs "Unforgivable", "Soft" vs "Hard", "Cheap" vs "Expensive", "Quiet" vs "Loud", "Trashy" vs "Classy".
     - Non-antonym spectrums & cultural continuums: "Blue" vs "Green", "Kid food" vs "Adult food", "Old-fashioned" vs "Futuristic", "Cat person" vs "Dog person", "Science" vs "Magic", "Snack" vs "Meal", "Geek" vs "Jock", "Comedy" vs "Drama".
3. **Bug: Return to Lobby does not return to lobby**:
   - *Root cause*: The "Return to Lobby" button dispatched `RESET_GAME` / `RESET_CIPHER`, which merely re-initialized a fresh round of `spectrumState` rather than clearing it to `null`. Because `spectrumState` remained non-null, `App.tsx` stayed in game mode.
   - *Fix*: Introduce an explicit `returnToLobby()` handler on the Host that sets `spectrumState = null` and `cipherState = null`, broadcasting the reset to all peers so every client returns to `LobbyView`.

## 2. Step-by-Step Plan
1. **Fix Bot Guess Value**:
   - Update `SpectrumAction['LOCK_IN_GUESS']` to include `guess?: number`.
   - Update `NetworkContext.tsx` reducer and bot coordinator.
   - Enhance `generateChaosGuess()` in `botService.ts` to use uniform/varied RNG across $[5, 95]$.
2. **Overhaul Card Deck**:
   - Replace wordy cards in `src/games/spectrum/spectrumDecks.ts` with 100+ clean, punchy, curated cards.
3. **Implement Real Return-to-Lobby**:
   - Add `returnToLobby` action in `NetworkContext.tsx`.
   - Update `App.tsx` navigation header to call `returnToLobby()`.
4. **Verification**:
   - Run `npm test` to verify unit tests.
   - Run `npm run build` to confirm compilation.
   - Verify Chaos Bot produces varied guesses in automated tests.
