import { TeamId } from './network';
export type { TeamId };

export type CipherPhase =
  | 'ENCRYPTING'         // Active encryptors on both/current team enter 3 clues
  | 'INTERCEPTING'       // Opponents guess 3-digit code from clue history
  | 'DECRYPTING'         // Teammates guess 3-digit code
  | 'ROUND_REVEAL'       // Codes revealed, tokens evaluated
  | 'GAME_OVER';         // One team reached 2 interception tokens or 2 miscommunication tokens

export interface TeamKeywords {
  1: string;
  2: string;
  3: string;
  4: string;
  [key: number]: string | undefined;
}

export interface ClueEntry {
  round: number;
  wordIndex: number; // 1, 2, 3, or 4
  clue: string;
}

export interface RoundTurn {
  team: TeamId;
  encryptorId: string;
  secretCode: [number, number, number]; // e.g. [2, 4, 1]
  clues: [string, string, string];
  interceptGuess?: [number, number, number];
  decryptGuess?: [number, number, number];
  interceptSuccess?: boolean;
  decryptSuccess?: boolean;
}

export interface TeamCipherState {
  keywords: TeamKeywords;
  interceptionTokens: number;   // 2 to win
  miscommunicationTokens: number; // 2 to lose
  clueHistory: Record<number, string[]>; // slot 1-4 -> array of past clues
  opponentNotes: Record<number, string>; // player's notes on what opponent keyword might be
  lastEncryptorId?: string;
}

export interface CipherGameState {
  phase: CipherPhase;
  roundNumber: number;
  activeTeamTurn: TeamId; // or simultaneous
  whiteTeam: TeamCipherState;
  blackTeam: TeamCipherState;
  currentTurn: RoundTurn | null;
  history: RoundTurn[];
  winner: TeamId | 'tie' | null;
  winReason?: string;
}

export type CipherAction =
  | { type: 'START_CIPHER' }
  | { type: 'SUBMIT_CLUES'; clues: [string, string, string] }
  | { type: 'SUBMIT_INTERCEPT_GUESS'; guess: [number, number, number] }
  | { type: 'SUBMIT_DECRYPT_GUESS'; guess: [number, number, number] }
  | { type: 'UPDATE_OPPONENT_NOTE'; team: TeamId; slot: number; note: string }
  | { type: 'NEXT_CIPHER_ROUND' }
  | { type: 'RESET_CIPHER' };
