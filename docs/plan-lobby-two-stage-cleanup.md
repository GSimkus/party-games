# Implementation Plan: 2-Stage Game Lobby & Bot Setup Cleanup

## Brainstorm
### Goal
Eliminate lobby & bot-setup friction by replacing the crowded single-page Lobby with a clean **2-stage flow**:
1. **Stage 1 (Pick a Game Box):** Focused grid of all 6 games + live room code & player count pill (humans can join at any time).
2. **Stage 2 (Game-Specific Staging Room):** Only the settings, bot controls, team assignments, and player-count caps that matter for the chosen game, with a `← Change Game` button.

### Key Rules
- **No silent player drops:** Create a centralized `GAME_META` config (`src/config/games.ts`) declaring `minPlayers`, `maxPlayers`, `idealMin`, `usesTeams`, `botKind: 'llm' | 'strategy'`.
- **Auto-Spectate over cap:** If more playable players are in the room than `GAME_META[gameId].maxPlayers` (e.g. `2` for Bidding War, `6` for Poison Pill, `8` for Cancel-Out), extras are clearly marked **Spectating (over cap)** — humans can still join anytime and play when a seat opens or the game changes.
- **Unified bot fields:** Store both `botType` (`local` / `gemini` / `chaos`) and `botPersonality` (`balanced` / `aggressive` / `conservative` / `chaos`) on `Player` so switching games never breaks or hides what a bot will do.
- **No irrelevant bot chrome:** Strategy games (`bidding_war`, `poison_pill`) never prompt for Gemini keys or download `bge-small`.

## Steps
1. Create `src/config/games.ts` with `GAME_META` and pure helper `partitionPlayersForGame(players, gameId)` (plus unit tests in `src/config/__tests__/games.test.ts`).
2. Add `botPersonality?: StrategyBotPersonality` to `src/types/network.ts` and support `setBotPersonality` in `NetworkContext.tsx` (also wiring `botPersonality` into both `initBiddingWarState` and `initPoisonPillState` / `pickPoisonPillBotAction`).
3. Update `src/components/lobby/LobbyView.tsx` into the 2-stage flow (Stage 1: Game Picker, Stage 2: Game-Specific Setup & Player/Bot Strip with inline `Spectating` overflow badges + 1-click bot personality cycle + clear Launch guardrails).
4. Make `src/components/modals/AddBotModal.tsx` game-aware (hide team picker outside Cipher; hide LLM/API fields in strategy games).
5. Run `npm test` and `npm run build`.
