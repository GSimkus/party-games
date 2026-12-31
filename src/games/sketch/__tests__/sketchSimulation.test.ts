import { describe, it, expect } from 'vitest';
import {
  applySketchAction,
  getAssignedChain,
  getCurrentStepKind,
  getExpectedBluffers,
  getExpectedVoters,
  getPlayerStandings,
  initSketchGameState
} from '../sketchLogic';
import { Player } from '../../../types/network';
import { SketchGameState, SketchMode } from '../../../types/sketch';

function makePlayer(id: string, opts: Partial<Player> = {}): Player {
  return {
    id,
    name: opts.name || id,
    avatar: opts.avatar || '🎨',
    color: opts.color || '#fff',
    role: opts.role || 'player',
    team: 'white',
    isHost: !!opts.isHost,
    connected: true,
    isBot: !!opts.isBot,
    botType: opts.botType
  };
}

function simulateFullSketchGame(players: Player[], mode: SketchMode): SketchGameState {
  let state = initSketchGameState(players, mode);
  const playable = players.filter(
    p => p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot) && (p.connected || p.isBot)
  );

  let guard = 0;
  while (state.phase !== 'CHAIN_REVEAL') {
    guard += 1;
    if (guard > 200) {
      throw new Error(
        `Sketch deadlock in mode=${mode}, phase=${state.phase}, step=${state.currentStepIndex}, chain=${state.activeChainIndex}`
      );
    }

    if (state.phase === 'STEP_ACTIVE') {
      const kind = getCurrentStepKind(state);
      let submittedAny = false;
      for (const p of playable) {
        const chain = getAssignedChain(state, p.id);
        expect(chain).toBeDefined();
        if (!chain || state.stepSubmitted[chain.id]) continue;
        if (kind === 'draw') {
          state = applySketchAction(
            state,
            {
              type: 'SUBMIT_DRAWING',
              chainId: chain.id,
              playerId: p.id,
              strokes: [
                {
                  kind: 'stroke',
                  color: '#1f2022',
                  width: 0.016,
                  pts: [[0.1, 0.1], [0.5, 0.5]]
                }
              ]
            },
            players
          );
        } else {
          state = applySketchAction(
            state,
            {
              type: 'SUBMIT_CAPTION',
              chainId: chain.id,
              playerId: p.id,
              text: `${p.id}-caption-s${state.currentStepIndex}`
            },
            players
          );
        }
        submittedAny = true;
      }
      if (!submittedAny) {
        throw new Error(`No submissions possible in STEP_ACTIVE (mode=${mode})`);
      }
      continue;
    }

    if (state.phase === 'FINALE_BLUFF') {
      const chain = state.chains[state.activeChainIndex];
      const expected = getExpectedBluffers(state, chain);
      expect(expected.every(id => players.find(p => p.id === id)?.role !== 'spectator_tv')).toBe(true);
      for (const pid of expected) {
        if (chain.bluffs[pid] !== undefined) continue;
        state = applySketchAction(
          state,
          {
            type: 'SUBMIT_BLUFF',
            chainId: chain.id,
            playerId: pid,
            text: `${pid}-bluff-c${state.activeChainIndex}`
          },
          players
        );
      }
      continue;
    }

    if (state.phase === 'FINALE_VOTE') {
      const chain = state.chains[state.activeChainIndex];
      const expected = getExpectedVoters(state, chain);
      expect(expected.every(id => players.find(p => p.id === id)?.role !== 'spectator_tv')).toBe(true);
      for (const pid of expected) {
        if (chain.votes[pid] !== undefined) continue;
        const pick = chain.voteOptions.find(opt => opt.authorId !== pid) || chain.voteOptions[0];
        state = applySketchAction(
          state,
          {
            type: 'SUBMIT_VOTE',
            chainId: chain.id,
            voterId: pid,
            optionId: pick.id
          },
          players
        );
      }
      continue;
    }

    if (state.phase === 'FINALE_REVEAL') {
      state = applySketchAction(state, { type: 'ADVANCE_FINALE' }, players);
      continue;
    }
  }

  return state;
}

describe('Sketch (Pass the Picture & Doodle-Lie) Autonomous Simulation', () => {
  it('completes Pass the Picture with [TV Display, Human, Gemini, Local]', () => {
    const players = [
      makePlayer('tv-host', { role: 'spectator_tv', isHost: true, name: 'Spectator Display' }),
      makePlayer('human-1', { name: 'Human' }),
      makePlayer('gem-1', { isBot: true, botType: 'gemini', name: 'Gemini Bot' }),
      makePlayer('loc-1', { isBot: true, botType: 'local', name: 'Local Bot' })
    ];

    const finalState = simulateFullSketchGame(players, 'pass_the_picture');
    expect(finalState.phase).toBe('CHAIN_REVEAL');
    const standings = getPlayerStandings(finalState, players);
    expect(standings).toHaveLength(3);
    expect(standings.some(s => s.player.id === 'tv-host')).toBe(false);
  });

  it('completes Doodle-Lie (doodle_lie) with [TV Display, Human, Gemini, Local]', () => {
    const players = [
      makePlayer('tv-host', { role: 'spectator_tv', isHost: true, name: 'Spectator Display' }),
      makePlayer('human-1', { name: 'Human' }),
      makePlayer('gem-1', { isBot: true, botType: 'gemini', name: 'Gemini Bot' }),
      makePlayer('loc-1', { isBot: true, botType: 'local', name: 'Local Bot' })
    ];

    const finalState = simulateFullSketchGame(players, 'doodle_lie');
    expect(finalState.phase).toBe('CHAIN_REVEAL');
    expect(finalState.chains).toHaveLength(3);
  });

  it('completes N=2 Pass the Picture ([Human, Local]) without hanging or self-bluffing', () => {
    const players = [
      makePlayer('human-1', { isHost: true }),
      makePlayer('loc-1', { isBot: true, botType: 'local' })
    ];

    const finalState = simulateFullSketchGame(players, 'pass_the_picture');
    expect(finalState.phase).toBe('CHAIN_REVEAL');
  });

  it('completes all-bot 4-player Pass the Picture and Doodle-Lie games', () => {
    const players = [
      makePlayer('b1', { isBot: true, botType: 'gemini' }),
      makePlayer('b2', { isBot: true, botType: 'local' }),
      makePlayer('b3', { isBot: true, botType: 'chaos' }),
      makePlayer('b4', { isBot: true, botType: 'local' })
    ];

    expect(simulateFullSketchGame(players, 'pass_the_picture').phase).toBe('CHAIN_REVEAL');
    expect(simulateFullSketchGame(players, 'doodle_lie').phase).toBe('CHAIN_REVEAL');
  });
});
