export type SpectrumPhase =
  | 'WAITING_FOR_CLUE'  // Clue-giver sees target & card, types clue
  | 'GUESSING'           // Guesser clients position needle & lock in
  | 'REVEAL'             // Visor opens, all needles shown, scores calculated
  | 'ROUND_SUMMARY';     // Leaderboard / round points breakdown

export interface SpectrumCard {
  id: string;
  left: string;
  right: string;
  category?: string;
}

export interface PlayerGuess {
  playerId: string;
  guess: number; // 0 to 100
  lockedIn: boolean;
  lockedInAt?: number;
  reasoning?: string; // Optional reasoning quote from AI or player
}

export interface SpectrumRoundScore {
  target: number;
  clueGiverId: string;
  clue: string;
  clueReasoning?: string; // Secret rationale or excuse from clue-giver revealed after guessing
  card: SpectrumCard;
  guesses: Record<string, number>; // playerId -> guess
  reasonings?: Record<string, string>; // playerId -> reasoning quote
  meanGuess: number;
  stdDev: number;
  consensusBonus: number; // Large bonus awarded when room agrees on the correct zone (0 if wildly wrong)
  clueGiverProximityPoints: number; // Sum of proximity points for each player in range
  clueGiverPoints: number; // Total points awarded to clue-giver (proximity + consensus)
  guesserProximityPoints: Record<string, number>; // playerId -> proximity points
  guesserPoints: Record<string, number>; // playerId -> total points awarded (proximity + consensus)
}

export interface SpectrumGameState {
  phase: SpectrumPhase;
  roundNumber: number;
  currentClueGiverId: string;
  currentCard: SpectrumCard | null;
  secretTarget: number; // 0 to 100
  targetHash?: string;  // Salted hash sent to guessers during clue/guess phase
  targetSalt?: string;
  clue: string;
  clueReasoning?: string; // Secret rationale or excuse from clue-giver
  guesses: Record<string, PlayerGuess>; // playerId -> guess
  scores: Record<string, number>;       // playerId -> total score
  teamScores?: { white: number; black: number };
  roundHistory: SpectrumRoundScore[];
  redrawsUsed: number;
}

export type SpectrumAction =
  | { type: 'START_GAME' }
  | { type: 'SUBMIT_CLUE'; clue: string; reasoning?: string }
  | { type: 'REDRAW_CARD' }
  | { type: 'UPDATE_GUESS'; playerId: string; guess: number; reasoning?: string }
  | { type: 'LOCK_IN_GUESS'; playerId: string; guess?: number; reasoning?: string }
  | { type: 'TRIGGER_REVEAL' }
  | { type: 'NEXT_ROUND' }
  | { type: 'RESET_GAME' };
