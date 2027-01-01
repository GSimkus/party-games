import { describe, it, expect } from 'vitest';
import {
  initBiddingWarState,
  isValidCounterBid,
  pickBiddingWarBotAction,
  reduceBiddingWarAction
} from '../biddingWarLogic';
import { Player } from '../../../types/network';

function makePlayer(id: string, opts: Partial<Player> = {}): Player {
  return {
    id,
    name: opts.name || id,
    avatar: '🎖️',
    color: '#fff',
    role: opts.role || 'player',
    team: 'white',
    isHost: !!opts.isHost,
    connected: true,
    isBot: !!opts.isBot,
    botType: opts.botType
  };
}

describe('Bidding War (True Sum-Deduction Rules) Simulation', () => {
  it('enforces counter-bid must be at least 2 away from first bid', () => {
    expect(isValidCounterBid(13, 11)).toBe(true);
    expect(isValidCounterBid(13, 12)).toBe(false);
    expect(isValidCounterBid(13, 13)).toBe(false);
    expect(isValidCounterBid(13, 14)).toBe(false);
    expect(isValidCounterBid(13, 15)).toBe(true);
    expect(isValidCounterBid(13, 2)).toBe(true);
    expect(isValidCounterBid(13, 20)).toBe(true);
  });

  it('awards 2 extra bonus cards on an exact sum guess', () => {
    const players = [makePlayer('p1'), makePlayer('p2')];
    let state = initBiddingWarState(players);
    state = {
      ...state,
      currentCards: {
        p1: { id: '7♥', label: '7', suit: '♥', value: 7 },
        p2: { id: '6♠', label: '6', suit: '♠', value: 6 }
      }
    };

    const stacksBefore = state.stacks.p1.length;
    state = reduceBiddingWarAction(state, { type: 'SUBMIT_FIRST_BID', playerId: 'p1', bid: 13 }, players);
    state = reduceBiddingWarAction(state, { type: 'SUBMIT_COUNTER_BID', playerId: 'p2', bid: 15 }, players);

    expect(state.phase).toBe('ROUND_REVEAL');
    expect(state.exactBonusWinnerId).toBe('p1');
    expect(state.wonPiles.p1).toHaveLength(4); // 2 battle + 2 bonus
    expect(state.stacks.p1).toHaveLength(stacksBefore - 1);
  });

  it('triggers a Bidding War on equidistant bids and resolves call rule (< bid vs >= bid)', () => {
    const players = [makePlayer('p1'), makePlayer('p2')];
    let state = initBiddingWarState(players);
    // Actual sum = 13; p1 bids 12 (diff 1), p2 bids 14 (diff 1) -> WAR!
    state = {
      ...state,
      currentCards: {
        p1: { id: '7♥', label: '7', suit: '♥', value: 7 },
        p2: { id: '6♠', label: '6', suit: '♠', value: 6 }
      }
    };
    state = reduceBiddingWarAction(state, { type: 'SUBMIT_FIRST_BID', playerId: 'p1', bid: 12 }, players);
    state = reduceBiddingWarAction(state, { type: 'SUBMIT_COUNTER_BID', playerId: 'p2', bid: 14 }, players);
    expect(state.phase).toBe('WAR_BIDDING');

    // Force war cards summing to exactly 23 (A=18, B=22, A=23, B=24, A=Call -> A wins since 23 < 24!)
    state = {
      ...state,
      warCards: {
        p1: [
          { id: '6♦', label: '6', suit: '♦', value: 6 },
          { id: '5♣', label: '5', suit: '♣', value: 5 }
        ],
        p2: [
          { id: '7♠', label: '7', suit: '♠', value: 7 },
          { id: '5♥', label: '5', suit: '♥', value: 5 }
        ]
      }
    };
    state = reduceBiddingWarAction(state, { type: 'WAR_RAISE', playerId: 'p1', amount: 18 }, players);
    state = reduceBiddingWarAction(state, { type: 'WAR_RAISE', playerId: 'p2', amount: 22 }, players);
    state = reduceBiddingWarAction(state, { type: 'WAR_RAISE', playerId: 'p1', amount: 23 }, players);
    state = reduceBiddingWarAction(state, { type: 'WAR_RAISE', playerId: 'p2', amount: 24 }, players);
    state = reduceBiddingWarAction(state, { type: 'WAR_CALL', playerId: 'p1' }, players);

    expect(state.phase).toBe('WAR_REVEAL');
    expect(state.warWinnerId).toBe('p1'); // 23 < 24 -> caller (p1) wins all 6!
    expect(state.wonPiles.p1).toHaveLength(6);
  });

  it('completes a full 26-card duel to GAME_OVER without deadlocks and alternates first bidder', () => {
    const players = [
      makePlayer('tv', { role: 'spectator_tv', isHost: true, name: 'Spectator Display' }),
      makePlayer('b1', { isBot: true }),
      makePlayer('b2', { isBot: true })
    ];

    let state = initBiddingWarState(players, { b1: 'aggressive', b2: 'conservative' });
    expect(state.playerOrder).not.toContain('tv');

    let guard = 0;
    while (state.phase !== 'GAME_OVER') {
      guard += 1;
      if (guard > 400) throw new Error(`Deadlock in Bidding War at round ${state.roundNumber} phase=${state.phase}`);

      if (state.phase === 'ROUND_REVEAL' || state.phase === 'WAR_REVEAL') {
        const prevFirst = state.firstBidderId;
        state = reduceBiddingWarAction(state, { type: 'NEXT_ROUND' }, players);
        if (state.phase === 'FIRST_BID') {
          expect(state.firstBidderId).not.toBe(prevFirst);
        }
        continue;
      }

      const act = pickBiddingWarBotAction(state, state.activePlayerId);
      if (!act) throw new Error(`No bot action in phase ${state.phase}`);
      state = reduceBiddingWarAction(state, act, players);
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.winnerId).toBeTruthy();
    expect(state.winnerId).not.toBe('tv');
  });
});
