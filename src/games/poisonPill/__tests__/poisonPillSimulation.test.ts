import { describe, it, expect } from 'vitest';
import {
  initPoisonPillState,
  pickPoisonPillBotAction,
  reducePoisonPillAction
} from '../poisonPillLogic';
import { Player } from '../../../types/network';

function makePlayer(id: string, opts: Partial<Player> = {}): Player {
  return {
    id,
    name: opts.name || id,
    avatar: '💊',
    color: '#fff',
    role: opts.role || 'player',
    team: 'white',
    isHost: !!opts.isHost,
    connected: true,
    isBot: !!opts.isBot,
    botType: opts.botType
  };
}

describe('Poison Pill Autonomous Simulation', () => {
  it('completes a full game to GAME_OVER without deadlocks and excludes Spectator Display', () => {
    const players = [
      makePlayer('tv', { role: 'spectator_tv', isHost: true, name: 'Spectator Display' }),
      makePlayer('p1', { isBot: true }),
      makePlayer('p2', { isBot: true }),
      makePlayer('p3', { isBot: true })
    ];

    let state = initPoisonPillState(players);
    expect(state.playerOrder).not.toContain('tv');

    let guard = 0;
    while (state.phase !== 'GAME_OVER') {
      guard += 1;
      if (guard > 400) {
        throw new Error(`Poison Pill deadlock at round ${state.roundNumber} phase=${state.phase}`);
      }

      if (state.phase === 'ROUND_END') {
        state = reducePoisonPillAction(state, { type: 'NEXT_ROUND' }, players);
        continue;
      }

      if (state.phase === 'FIRST_PLACE') {
        for (const id of state.playerOrder) {
          const act = pickPoisonPillBotAction(state, id);
          if (act) state = reducePoisonPillAction(state, act, players);
        }
        continue;
      }

      const act = pickPoisonPillBotAction(state, state.activePlayerId);
      if (!act) throw new Error(`No bot action for ${state.activePlayerId} in phase ${state.phase}`);
      state = reducePoisonPillAction(state, act, players);
    }

    expect(state.phase).toBe('GAME_OVER');
    expect(state.winnerId).toBeTruthy();
    expect(state.winnerId).not.toBe('tv');
  });

  it('enforces flipping own stack before any opponent stack', () => {
    const players = [makePlayer('p1'), makePlayer('p2')];
    let state = initPoisonPillState(players);
    state = reducePoisonPillAction(state, { type: 'PLACE_CHIP', playerId: 'p1', kind: 'safe' }, players);
    state = reducePoisonPillAction(state, { type: 'PLACE_CHIP', playerId: 'p2', kind: 'safe' }, players);
    state = reducePoisonPillAction(state, { type: 'BID', playerId: 'p1', amount: 2 }, players);

    expect(state.phase).toBe('FLIPPING');
    // Attempt to flip p2 before own stack -> ignored
    const rejected = reducePoisonPillAction(
      state,
      { type: 'FLIP_STACK', challengerId: 'p1', targetOwnerId: 'p2' },
      players
    );
    expect(rejected.playerStates.p2.revealedCount).toBe(0);

    // Flip own stack first -> allowed!
    const ok = reducePoisonPillAction(
      state,
      { type: 'FLIP_STACK', challengerId: 'p1', targetOwnerId: 'p1' },
      players
    );
    expect(ok.playerStates.p1.revealedCount).toBe(1);
  });
});
