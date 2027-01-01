import { describe, it, expect } from 'vitest';
import {
  evaluateHints,
  initCancelOutState,
  pickChaosCancelOutHint,
  reduceCancelOutAction
} from '../cancelOutLogic';
import { Player } from '../../../types/network';

function makePlayer(id: string, opts: Partial<Player> = {}): Player {
  return {
    id,
    name: opts.name || id,
    avatar: '🎱',
    color: '#fff',
    role: opts.role || 'player',
    team: 'white',
    isHost: !!opts.isHost,
    connected: true,
    isBot: !!opts.isBot,
    botType: opts.botType
  };
}

describe('Cancel-Out Autonomous Simulation', () => {
  it('cancels duplicate hints and hints matching the target word', () => {
    const players = [makePlayer('g'), makePlayer('p1'), makePlayer('p2'), makePlayer('p3'), makePlayer('p4')];
    const evaluated = evaluateHints(
      { p1: 'Light', p2: 'lights', p3: 'lantern', p4: 'Festival' },
      'LANTERN',
      players
    );

    expect(evaluated.find((h) => h.playerId === 'p1')?.cancelled).toBe(true);
    expect(evaluated.find((h) => h.playerId === 'p2')?.cancelled).toBe(true);
    expect(evaluated.find((h) => h.playerId === 'p3')?.cancelReason).toBe('contains_target');
    expect(evaluated.find((h) => h.playerId === 'p4')?.cancelled).toBe(false);
  });

  it('completes a full 8-round game excluding Spectator Display', () => {
    const players = [
      makePlayer('tv', { role: 'spectator_tv', isHost: true, name: 'Spectator Display' }),
      makePlayer('h1', { name: 'Human' }),
      makePlayer('b1', { isBot: true, botType: 'local' }),
      makePlayer('b2', { isBot: true, botType: 'chaos' })
    ];

    let state = initCancelOutState(players, 8);
    expect(state.playerOrder).not.toContain('tv');

    for (let r = 1; r <= 8; r++) {
      expect(state.phase).toBe('HINTING');
      expect(state.currentGuesserId).not.toBe('tv');
      const hintGivers = state.playerOrder.filter((id) => id !== state.currentGuesserId);
      for (const id of hintGivers) {
        state = reduceCancelOutAction(
          state,
          { type: 'SUBMIT_HINT', playerId: id, hint: pickChaosCancelOutHint(state.targetWord) },
          players
        );
      }
      expect(state.phase).toBe('CANCEL_REVEAL');
      state = reduceCancelOutAction(state, { type: 'START_GUESSING' }, players);
      expect(state.phase).toBe('GUESSING');
      state = reduceCancelOutAction(
        state,
        { type: 'SUBMIT_GUESS', playerId: state.currentGuesserId, guess: r % 2 === 0 ? state.targetWord : 'WRONG' },
        players
      );
      expect(state.phase).toBe('ROUND_REVEAL');
      state = reduceCancelOutAction(state, { type: 'NEXT_ROUND' }, players);
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.score).toBe(4);
    expect(state.history).toHaveLength(8);
  });
});
