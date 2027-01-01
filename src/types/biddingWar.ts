export type BiddingWarPersonality = 'balanced' | 'aggressive' | 'conservative' | 'chaos';

export type BiddingWarPhase =
  | 'FIRST_BID'     // First bidder sees own card & enters sum guess (2..20)
  | 'COUNTER_BID'   // Second bidder sees own card & enters sum guess >= 2 away from firstBid
  | 'ROUND_REVEAL'  // Both cards revealed; closest wins 2 (exact = +2 bonus); tie -> war!
  | 'WAR_BIDDING'   // Both peek at next 2 cards each; alternate raising sum guess or CALL
  | 'WAR_REVEAL'    // All 4 war cards exposed; caller wins all 6 if sum < bid else bidder wins
  | 'GAME_OVER';

export interface PlayingCard {
  id: string;
  label: string; // 'A', '2'..'10', 'J', 'Q', 'K'
  suit: '♠' | '♥' | '♦' | '♣';
  value: number; // A=1, 2-10=face, J/Q/K=10 (max 2-card sum = 20)
}

export interface BiddingWarRoundSummary {
  roundNumber: number;
  cards: Record<string, PlayingCard>;
  bids: Record<string, number>;
  actualSum: number;
  winnerId: string | null;
  exactBonus: boolean;
  wasWar: boolean;
  warCards?: Record<string, [PlayingCard, PlayingCard]>;
  warSum?: number;
  warFinalBid?: number;
  warCallerId?: string;
}

export interface BiddingWarGameState {
  phase: BiddingWarPhase;
  roundNumber: number;
  playerOrder: [string, string]; // Exactly 2 players
  firstBidderId: string;
  activePlayerId: string;
  stacks: Record<string, PlayingCard[]>; // Remaining face-down cards (starts at 26 each)
  wonPiles: Record<string, PlayingCard[]>; // Captured cards
  playedPool: PlayingCard[]; // Face-up cards played so far (used for short-stack war fallback)
  currentCards: Record<string, PlayingCard>; // Current battle's 1 card each
  firstBid: number | null;
  counterBid: number | null;
  exactBonusWinnerId: string | null;
  lastRoundWinnerId: string | null;
  // Bidding War state
  warCards: Record<string, PlayingCard[]>; // 2 peek cards per player (4 total)
  warCurrentBid: number | null;
  warLastBidderId: string | null;
  warCallerId: string | null;
  warWinnerId: string | null;
  warHistory: Array<{ playerId: string; action: 'bid' | 'call'; amount?: number }>;
  // Bots
  personalities: Record<string, BiddingWarPersonality>;
  history: BiddingWarRoundSummary[];
  winnerId: string | 'tie' | null;
}

export type BiddingWarAction =
  | { type: 'SUBMIT_FIRST_BID'; playerId: string; bid: number }
  | { type: 'SUBMIT_COUNTER_BID'; playerId: string; bid: number }
  | { type: 'START_WAR' }
  | { type: 'WAR_RAISE'; playerId: string; amount: number }
  | { type: 'WAR_CALL'; playerId: string }
  | { type: 'NEXT_ROUND' }
  | { type: 'SET_BOT_PERSONALITY'; playerId: string; personality: BiddingWarPersonality }
  | { type: 'RESET_BIDDING_WAR' };
