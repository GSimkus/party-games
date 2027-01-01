import {
  BiddingWarAction,
  BiddingWarGameState,
  BiddingWarPersonality,
  PlayingCard
} from '../../types/biddingWar';
import { Player } from '../../types/network';

const SUITS: Array<'♠' | '♥' | '♦' | '♣'> = ['♠', '♥', '♦', '♣'];
const RANKS: Array<{ label: string; value: number }> = [
  { label: 'A', value: 1 },
  { label: '2', value: 2 },
  { label: '3', value: 3 },
  { label: '4', value: 4 },
  { label: '5', value: 5 },
  { label: '6', value: 6 },
  { label: '7', value: 7 },
  { label: '8', value: 8 },
  { label: '9', value: 9 },
  { label: '10', value: 10 },
  { label: 'J', value: 10 },
  { label: 'Q', value: 10 },
  { label: 'K', value: 10 }
];

export function buildShuffledDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of SUITS) {
    for (const r of RANKS) {
      deck.push({ id: `${r.label}${suit}`, label: r.label, suit, value: r.value });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function getPlayableBiddingWarPlayers(players: Player[]): Player[] {
  return players
    .filter((p) => p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot) && (p.connected || p.isBot))
    .slice(0, 2);
}

export function isValidCounterBid(firstBid: number, counterBid: number): boolean {
  if (!Number.isInteger(counterBid) || counterBid < 2 || counterBid > 20) return false;
  return Math.abs(counterBid - firstBid) >= 2;
}

export function getLegalCounterBids(firstBid: number): number[] {
  const legal: number[] = [];
  for (let v = 2; v <= 20; v++) {
    if (Math.abs(v - firstBid) >= 2) legal.push(v);
  }
  return legal;
}

function drawNextCardsForBattle(
  stacks: Record<string, PlayingCard[]>,
  order: [string, string]
): { nextStacks: Record<string, PlayingCard[]>; drawn: Record<string, PlayingCard> } | null {
  const [p0, p1] = order;
  const s0 = stacks[p0] || [];
  const s1 = stacks[p1] || [];
  if (s0.length === 0 || s1.length === 0) return null;
  return {
    nextStacks: {
      [p0]: s0.slice(1),
      [p1]: s1.slice(1)
    },
    drawn: {
      [p0]: s0[0],
      [p1]: s1[0]
    }
  };
}

function drawWarCardsForPlayer(
  stack: PlayingCard[],
  playedPool: PlayingCard[],
  needed = 2
): { taken: PlayingCard[]; nextStack: PlayingCard[]; remainingPool: PlayingCard[] } {
  const taken: PlayingCard[] = [];
  let nextStack = [...stack];
  let remainingPool = [...playedPool];

  while (taken.length < needed && nextStack.length > 0) {
    taken.push(nextStack.shift()!);
  }

  // Short-stack fallback: pull random cards from already-played face-up cards
  while (taken.length < needed && remainingPool.length > 0) {
    const idx = Math.floor(Math.random() * remainingPool.length);
    taken.push(remainingPool.splice(idx, 1)[0]);
  }

  return { taken, nextStack, remainingPool };
}

export function initBiddingWarState(
  players: Player[],
  personalities: Record<string, BiddingWarPersonality> = {}
): BiddingWarGameState {
  const active = getPlayableBiddingWarPlayers(players);
  const p0 = active[0]?.id || 'p1';
  const p1 = active[1]?.id || 'p2';
  const order: [string, string] = [p0, p1];

  const deck = buildShuffledDeck();
  const initialStacks: Record<string, PlayingCard[]> = {
    [p0]: deck.slice(0, 26),
    [p1]: deck.slice(26, 52)
  };
  const drawnRes = drawNextCardsForBattle(initialStacks, order)!;

  return {
    phase: 'FIRST_BID',
    roundNumber: 1,
    playerOrder: order,
    firstBidderId: p0,
    activePlayerId: p0,
    stacks: drawnRes.nextStacks,
    wonPiles: { [p0]: [], [p1]: [] },
    playedPool: [],
    currentCards: drawnRes.drawn,
    firstBid: null,
    counterBid: null,
    exactBonusWinnerId: null,
    lastRoundWinnerId: null,
    warCards: {},
    warCurrentBid: null,
    warLastBidderId: null,
    warCallerId: null,
    warWinnerId: null,
    warHistory: [],
    personalities: {
      [p0]: personalities[p0] || 'balanced',
      [p1]: personalities[p1] || 'balanced'
    },
    history: [],
    winnerId: null
  };
}

function getOpponent(order: [string, string], id: string): string {
  return order[0] === id ? order[1] : order[0];
}

function finalizeGameIfDone(state: BiddingWarGameState): BiddingWarGameState {
  const [p0, p1] = state.playerOrder;
  const s0 = state.stacks[p0]?.length || 0;
  const s1 = state.stacks[p1]?.length || 0;
  if (s0 > 0 && s1 > 0) return state;

  const w0 = state.wonPiles[p0]?.length || 0;
  const w1 = state.wonPiles[p1]?.length || 0;
  const winnerId: string | 'tie' = w0 > w1 ? p0 : w1 > w0 ? p1 : 'tie';
  return {
    ...state,
    phase: 'GAME_OVER',
    winnerId
  };
}

export function reduceBiddingWarAction(
  current: BiddingWarGameState,
  action: BiddingWarAction,
  players: Player[]
): BiddingWarGameState {
  const [p0, p1] = current.playerOrder;

  switch (action.type) {
    case 'SET_BOT_PERSONALITY': {
      return {
        ...current,
        personalities: { ...current.personalities, [action.playerId]: action.personality }
      };
    }

    case 'SUBMIT_FIRST_BID': {
      if (current.phase !== 'FIRST_BID') return current;
      if (action.playerId !== current.firstBidderId) return current;
      if (!Number.isInteger(action.bid) || action.bid < 2 || action.bid > 20) return current;

      const oppId = getOpponent(current.playerOrder, action.playerId);
      return {
        ...current,
        phase: 'COUNTER_BID',
        firstBid: action.bid,
        activePlayerId: oppId
      };
    }

    case 'SUBMIT_COUNTER_BID': {
      if (current.phase !== 'COUNTER_BID') return current;
      if (action.playerId !== current.activePlayerId) return current;
      if (current.firstBid === null || !isValidCounterBid(current.firstBid, action.bid)) return current;

      const firstId = current.firstBidderId;
      const counterId = action.playerId;
      const actualSum =
        (current.currentCards[firstId]?.value || 0) + (current.currentCards[counterId]?.value || 0);
      const distFirst = Math.abs(current.firstBid - actualSum);
      const distCounter = Math.abs(action.bid - actualSum);

      // Tie -> Bidding War!
      if (distFirst === distCounter) {
        let pool = [...current.playedPool];
        const draw0 = drawWarCardsForPlayer(current.stacks[p0] || [], pool, 2);
        pool = draw0.remainingPool;
        const draw1 = drawWarCardsForPlayer(current.stacks[p1] || [], pool, 2);

        return {
          ...current,
          phase: 'WAR_BIDDING',
          counterBid: action.bid,
          stacks: { [p0]: draw0.nextStack, [p1]: draw1.nextStack },
          playedPool: draw1.remainingPool,
          warCards: { [p0]: draw0.taken, [p1]: draw1.taken },
          warCurrentBid: null,
          warLastBidderId: null,
          warCallerId: null,
          warWinnerId: null,
          warHistory: [],
          activePlayerId: current.firstBidderId
        };
      }

      const winnerId = distFirst < distCounter ? firstId : counterId;
      const exactBonus = (distFirst === 0 || distCounter === 0);
      const nextWon = {
        [p0]: [...(current.wonPiles[p0] || [])],
        [p1]: [...(current.wonPiles[p1] || [])]
      };
      const battleCards = [current.currentCards[p0], current.currentCards[p1]].filter(Boolean);
      let nextStacks = { ...current.stacks };
      const bonusCards: PlayingCard[] = [];

      if (exactBonus) {
        const extra = drawNextCardsForBattle(nextStacks, current.playerOrder);
        if (extra) {
          nextStacks = extra.nextStacks;
          bonusCards.push(extra.drawn[p0], extra.drawn[p1]);
        }
      }

      nextWon[winnerId].push(...battleCards, ...bonusCards);
      const nextPlayedPool = [...current.playedPool, ...battleCards, ...bonusCards];

      return {
        ...current,
        phase: 'ROUND_REVEAL',
        counterBid: action.bid,
        stacks: nextStacks,
        wonPiles: nextWon,
        playedPool: nextPlayedPool,
        lastRoundWinnerId: winnerId,
        exactBonusWinnerId: exactBonus ? winnerId : null,
        history: [
          {
            roundNumber: current.roundNumber,
            cards: { ...current.currentCards },
            bids: { [firstId]: current.firstBid, [counterId]: action.bid },
            actualSum,
            winnerId,
            exactBonus,
            wasWar: false
          },
          ...current.history
        ]
      };
    }

    case 'WAR_RAISE': {
      if (current.phase !== 'WAR_BIDDING') return current;
      if (action.playerId !== current.activePlayerId) return current;
      const minBid = current.warCurrentBid === null ? 4 : current.warCurrentBid + 1;
      if (!Number.isInteger(action.amount) || action.amount < minBid || action.amount > 40) return current;

      const oppId = getOpponent(current.playerOrder, action.playerId);
      return {
        ...current,
        warCurrentBid: action.amount,
        warLastBidderId: action.playerId,
        activePlayerId: oppId,
        warHistory: [...current.warHistory, { playerId: action.playerId, action: 'bid', amount: action.amount }]
      };
    }

    case 'WAR_CALL': {
      if (current.phase !== 'WAR_BIDDING') return current;
      if (action.playerId !== current.activePlayerId) return current;
      if (current.warCurrentBid === null || !current.warLastBidderId) return current;

      const callerId = action.playerId;
      const lastBidderId = current.warLastBidderId;
      const allWarCards = [...(current.warCards[p0] || []), ...(current.warCards[p1] || [])];
      const warSum = allWarCards.reduce((acc, c) => acc + c.value, 0);

      // Caller wins if actual war sum is strictly SMALLER than the called guess;
      // Last bidder wins if war sum MATCHES or is HIGHER.
      const warWinnerId = warSum < current.warCurrentBid ? callerId : lastBidderId;
      const battleCards = [current.currentCards[p0], current.currentCards[p1]].filter(Boolean);
      const potCards = [...battleCards, ...allWarCards];

      const nextWon = {
        [p0]: [...(current.wonPiles[p0] || [])],
        [p1]: [...(current.wonPiles[p1] || [])]
      };
      nextWon[warWinnerId].push(...potCards);

      return {
        ...current,
        phase: 'WAR_REVEAL',
        wonPiles: nextWon,
        playedPool: [...current.playedPool, ...potCards],
        warCallerId: callerId,
        warWinnerId,
        lastRoundWinnerId: warWinnerId,
        warHistory: [...current.warHistory, { playerId: callerId, action: 'call' }],
        history: [
          {
            roundNumber: current.roundNumber,
            cards: { ...current.currentCards },
            bids: { [current.firstBidderId]: current.firstBid || 0, [getOpponent(current.playerOrder, current.firstBidderId)]: current.counterBid || 0 },
            actualSum: (current.currentCards[p0]?.value || 0) + (current.currentCards[p1]?.value || 0),
            winnerId: warWinnerId,
            exactBonus: false,
            wasWar: true,
            warSum,
            warFinalBid: current.warCurrentBid,
            warCallerId: callerId
          },
          ...current.history
        ]
      };
    }

    case 'NEXT_ROUND': {
      if (current.phase !== 'ROUND_REVEAL' && current.phase !== 'WAR_REVEAL') return current;
      const maybeDone = finalizeGameIfDone(current);
      if (maybeDone.phase === 'GAME_OVER') return maybeDone;

      const drawnRes = drawNextCardsForBattle(current.stacks, current.playerOrder);
      if (!drawnRes) return finalizeGameIfDone({ ...current, phase: 'GAME_OVER' });

      const nextFirstBidder = getOpponent(current.playerOrder, current.firstBidderId);
      return {
        ...current,
        phase: 'FIRST_BID',
        roundNumber: current.roundNumber + 1,
        firstBidderId: nextFirstBidder,
        activePlayerId: nextFirstBidder,
        stacks: drawnRes.nextStacks,
        currentCards: drawnRes.drawn,
        firstBid: null,
        counterBid: null,
        exactBonusWinnerId: null,
        lastRoundWinnerId: null,
        warCards: {},
        warCurrentBid: null,
        warLastBidderId: null,
        warCallerId: null,
        warWinnerId: null,
        warHistory: []
      };
    }

    case 'RESET_BIDDING_WAR': {
      return initBiddingWarState(players, current.personalities);
    }

    default:
      return current;
  }
}

/**
 * Conventional zero-API strategy bots with selectable personalities.
 */
export function pickBiddingWarBotAction(
  state: BiddingWarGameState,
  botId: string
): BiddingWarAction | null {
  const personality = state.personalities[botId] || 'balanced';
  const expectedOppCard = 6.5; // Average of A=1, 2..10, J/Q/K=10 (~6.54)

  const jitter = (p: BiddingWarPersonality) => {
    if (p === 'chaos') return Math.floor(Math.random() * 7) - 3;
    if (p === 'aggressive') return Math.floor(Math.random() * 4) + 1; // Bluffs high
    if (p === 'conservative') return Math.floor(Math.random() * 2) - 1;
    return Math.floor(Math.random() * 3) - 1;
  };

  if (state.phase === 'FIRST_BID' && state.activePlayerId === botId) {
    const myVal = state.currentCards[botId]?.value || 6;
    const raw = Math.round(myVal + expectedOppCard + jitter(personality));
    const bid = Math.max(2, Math.min(20, raw));
    return { type: 'SUBMIT_FIRST_BID', playerId: botId, bid };
  }

  if (state.phase === 'COUNTER_BID' && state.activePlayerId === botId && state.firstBid !== null) {
    const myVal = state.currentCards[botId]?.value || 6;
    const target = myVal + expectedOppCard + (personality === 'chaos' ? jitter('chaos') : 0);
    const legal = getLegalCounterBids(state.firstBid);
    legal.sort((a, b) => Math.abs(a - target) - Math.abs(b - target));
    const pick = personality === 'chaos'
      ? legal[Math.floor(Math.random() * Math.min(4, legal.length))]
      : legal[0];
    return { type: 'SUBMIT_COUNTER_BID', playerId: botId, bid: pick };
  }

  if (state.phase === 'WAR_BIDDING' && state.activePlayerId === botId) {
    const myWarSum = (state.warCards[botId] || []).reduce((acc, c) => acc + c.value, 0);
    const estTotal = myWarSum + expectedOppCard * 2;
    const margin =
      personality === 'aggressive' ? 2.5 :
      personality === 'conservative' ? -0.5 :
      personality === 'chaos' ? (Math.random() * 6 - 2) :
      0.8;

    if (state.warCurrentBid === null) {
      const opening = Math.max(4, Math.min(36, Math.round(estTotal - 3 + jitter(personality))));
      return { type: 'WAR_RAISE', playerId: botId, amount: opening };
    }

    if (state.warCurrentBid >= estTotal + margin || state.warCurrentBid >= 40) {
      return { type: 'WAR_CALL', playerId: botId };
    }

    const raiseBy = personality === 'aggressive' ? 2 : 1;
    return {
      type: 'WAR_RAISE',
      playerId: botId,
      amount: Math.min(40, state.warCurrentBid + raiseBy)
    };
  }

  return null;
}
