export type CancelOutPhase = 'HINTING' | 'CANCEL_REVEAL' | 'GUESSING' | 'ROUND_REVEAL' | 'GAME_OVER';

export interface CancelOutHintEntry {
  playerId: string;
  playerName: string;
  raw: string;
  normalized: string;
  cancelled: boolean;
  cancelReason?: 'duplicate' | 'contains_target' | 'empty';
}

export interface CancelOutRoundResult {
  roundNumber: number;
  guesserId: string;
  targetWord: string;
  hints: CancelOutHintEntry[];
  guess: string;
  success: boolean;
}

export interface CancelOutGameState {
  phase: CancelOutPhase;
  roundNumber: number;
  totalRounds: number;
  playerOrder: string[];
  currentGuesserId: string;
  targetWord: string;
  usedWords: string[];
  submittedHints: Record<string, string>; // playerId -> raw hint
  evaluatedHints: CancelOutHintEntry[];
  guess: string;
  lastSuccess: boolean | null;
  score: number;
  deck?: 'easy' | 'standard';
  history: CancelOutRoundResult[];
}

export type CancelOutAction =
  | { type: 'SUBMIT_HINT'; playerId: string; hint: string }
  | { type: 'START_GUESSING' }
  | { type: 'SUBMIT_GUESS'; playerId: string; guess: string }
  | { type: 'NEXT_ROUND' }
  | { type: 'RESET_CANCEL_OUT' };
