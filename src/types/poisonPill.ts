export type PillKind = 'safe' | 'poison';

export type PoisonPillPhase =
  | 'FIRST_PLACE' // Everyone places 1 chip face-down simultaneously
  | 'ACTION'      // Active player either places another chip OR opens bidding
  | 'BIDDING'     // Raise bid or pass until one Challenger remains
  | 'FLIPPING'    // Challenger flips own stack first, then picks opponents' top chips
  | 'ROUND_END'   // Brief reveal of win/bust before next round
  | 'GAME_OVER';

export interface PoisonPillPlayerState {
  playerId: string;
  safeRemaining: number;
  poisonRemaining: number;
  stack: PillKind[]; // face-down chips played this round (index 0 = bottom, last = top)
  revealedCount: number; // how many top chips of this stack have been flipped this round
  wins: number; // 2 wins = game over victory
  eliminated: boolean;
  passed: boolean;
}

export interface PoisonPillGameState {
  phase: PoisonPillPhase;
  roundNumber: number;
  playerOrder: string[];
  playerStates: Record<string, PoisonPillPlayerState>;
  activePlayerId: string;
  highBidderId: string | null;
  currentBid: number;
  safeFlipped: number;
  lastFlipped: { ownerId: string; kind: PillKind } | null;
  roundOutcome: {
    challengerId: string;
    succeeded: boolean;
    hitOwnerId?: string;
    lostChipKind?: PillKind;
  } | null;
  winnerId: string | null;
}

export type PoisonPillAction =
  | { type: 'PLACE_CHIP'; playerId: string; kind: PillKind }
  | { type: 'BID'; playerId: string; amount: number }
  | { type: 'PASS_BID'; playerId: string }
  | { type: 'FLIP_STACK'; challengerId: string; targetOwnerId: string }
  | { type: 'NEXT_ROUND' }
  | { type: 'RESET_POISON_PILL' };
