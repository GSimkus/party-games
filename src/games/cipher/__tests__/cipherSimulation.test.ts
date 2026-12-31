import { describe, it, expect } from 'vitest';
import {
  getEligibleVoters,
  initCipherGameState,
  reduceCipherAction
} from '../cipherLogic';
import { CipherGameState, TeamId } from '../../../types/cipher';
import { Player } from '../../../types/network';

function makePlayer(
  id: string,
  team: TeamId,
  opts: Partial<Player> = {}
): Player {
  return {
    id,
    name: opts.name || id,
    avatar: opts.avatar || '🤖',
    color: opts.color || '#fff',
    role: opts.role || 'player',
    team,
    isHost: !!opts.isHost,
    connected: true,
    isBot: !!opts.isBot,
    botType: opts.botType
  };
}

/**
 * Simulates a single round to completion using the exact same rules
 * the host bot coordinator + UI enforce.
 * Throws if the round makes no progress (deadlock detection).
 */
function simulateFullRound(
  initial: CipherGameState,
  players: Player[],
  options: {
    reverseOrder?: boolean;
    alwaysInterceptCorrectly?: boolean;
    alwaysDecryptWrong?: boolean;
  } = {}
): CipherGameState {
  let state = initial;
  const teams: TeamId[] = options.reverseOrder ? ['black', 'white'] : ['white', 'black'];
  let guard = 0;

  while (state.phase !== 'ROUND_REVEAL' && state.phase !== 'GAME_OVER') {
    guard += 1;
    if (guard > 30) {
      throw new Error(
        `Deadlock detected in Round ${state.roundNumber} (phase=${state.phase}): ` +
          JSON.stringify(state.parallelTurns)
      );
    }

    let progressed = false;
    const parallel = state.parallelTurns!;

    // 1. Encryptors submit clues (humans + bots)
    for (const team of teams) {
      const turn = parallel[team];
      const encryptor = players.find(p => p.id === turn.encryptorId);
      expect(encryptor).toBeDefined();
      expect(encryptor?.role).not.toBe('spectator_tv');
      if (!turn.cluesSubmitted) {
        const next = reduceCipherAction(
          state,
          {
            type: 'SUBMIT_CLUES',
            team,
            clues: [`${team}-r${state.roundNumber}-a`, `${team}-r${state.roundNumber}-b`, `${team}-r${state.roundNumber}-c`]
          },
          players
        );
        if (next !== state) {
          state = next;
          progressed = true;
          break;
        }
      }
    }
    if (progressed) continue;

    // 2. Round 2+: opposing team intercepts immediately after clues arrive
    if (state.roundNumber > 1) {
      for (const team of teams) {
        const turn = state.parallelTurns![team];
        if (turn.cluesSubmitted && turn.interceptSuccess === undefined) {
          const oppTeam: TeamId = team === 'white' ? 'black' : 'white';
          const voters = getEligibleVoters(players, oppTeam, 'intercept');
          expect(voters.length).toBeGreaterThan(0);
          expect(voters.every(v => v.role !== 'spectator_tv')).toBe(true);

          const guess: [number, number, number] = options.alwaysInterceptCorrectly
            ? turn.secretCode
            : [((turn.secretCode[0] % 4) + 1), turn.secretCode[1], turn.secretCode[2]];

          for (const voter of voters) {
            state = reduceCipherAction(
              state,
              { type: 'SUBMIT_INTERCEPT_GUESS', team, voterId: voter.id, guess },
              players
            );
          }
          progressed = true;
          break;
        }
      }
      if (progressed) continue;
    }

    // 3. Decrypt own team's clues (Round 1 immediately; Round 2+ after own intercept)
    for (const team of teams) {
      const turn = state.parallelTurns![team];
      const oppTeam: TeamId = team === 'white' ? 'black' : 'white';
      const interceptSatisfied =
        state.roundNumber === 1 || state.parallelTurns![oppTeam].interceptSuccess !== undefined;

      if (turn.cluesSubmitted && interceptSatisfied && turn.decryptSuccess === undefined) {
        const voters = getEligibleVoters(players, team, 'decrypt', turn.encryptorId);
        expect(voters.length).toBeGreaterThan(0);
        expect(voters.every(v => v.role !== 'spectator_tv')).toBe(true);

        const guess: [number, number, number] = options.alwaysDecryptWrong
          ? [turn.secretCode[1], turn.secretCode[0], turn.secretCode[2]]
          : turn.secretCode;

        for (const voter of voters) {
          state = reduceCipherAction(
            state,
            { type: 'SUBMIT_DECRYPT_GUESS', team, voterId: voter.id, guess },
            players
          );
        }
        progressed = true;
        break;
      }
    }

    if (!progressed) {
      throw new Error(
        `No eligible move found in Round ${state.roundNumber} (phase=${state.phase})`
      );
    }
  }

  return state;
}

describe('Cipher Autonomous Full-Game Simulation', () => {
  it('completes [Human, Gemini] vs [Gemini, Local] without hanging across multiple rounds', () => {
    const players: Player[] = [
      makePlayer('human-1', 'white', { isHost: true, name: 'Human' }),
      makePlayer('gem-w', 'white', { isBot: true, botType: 'gemini', name: 'Gemini W' }),
      makePlayer('gem-b', 'black', { isBot: true, botType: 'gemini', name: 'Gemini B' }),
      makePlayer('loc-b', 'black', { isBot: true, botType: 'local', name: 'Local B' })
    ];

    let state = initCipherGameState(players, 'voting');
    expect(state.roundNumber).toBe(1);
    expect(state.parallelTurns).toBeDefined();

    // Round 1 (no intercept)
    state = simulateFullRound(state, players);
    expect(state.phase).toBe('ROUND_REVEAL');
    expect(state.whiteTeam.clueHistory[1].length + state.whiteTeam.clueHistory[2].length + state.whiteTeam.clueHistory[3].length + state.whiteTeam.clueHistory[4].length).toBe(3);
    expect(state.blackTeam.clueHistory[1].length + state.blackTeam.clueHistory[2].length + state.blackTeam.clueHistory[3].length + state.blackTeam.clueHistory[4].length).toBe(3);

    // Round 2 (with intercept, reversed order)
    state = reduceCipherAction(state, { type: 'NEXT_CIPHER_ROUND' }, players);
    expect(state.roundNumber).toBe(2);
    state = simulateFullRound(state, players, { reverseOrder: true, alwaysInterceptCorrectly: true });
    expect(state.phase).toBe('ROUND_REVEAL');
    expect(state.whiteTeam.interceptionTokens).toBe(1);
    expect(state.blackTeam.interceptionTokens).toBe(1);

    // Round 3 (2nd intercept -> immediate GAME_OVER short-circuit!)
    state = reduceCipherAction(state, { type: 'NEXT_CIPHER_ROUND' }, players);
    state = simulateFullRound(state, players, { alwaysInterceptCorrectly: true });
    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner).toBeTruthy();
  });

  it('never assigns Spectator Display (spectator_tv) as encryptor or voter in [TV, Human, Gemini] vs [Gemini, Local]', () => {
    const players: Player[] = [
      makePlayer('tv-host', 'white', { role: 'spectator_tv', isHost: true, name: 'Spectator Display' }),
      makePlayer('human-1', 'white', { name: 'Human' }),
      makePlayer('gem-w', 'white', { isBot: true, botType: 'gemini', name: 'Gemini W' }),
      makePlayer('gem-b', 'black', { isBot: true, botType: 'gemini', name: 'Gemini B' }),
      makePlayer('loc-b', 'black', { isBot: true, botType: 'local', name: 'Local B' })
    ];

    let state = initCipherGameState(players, 'voting');
    for (let r = 0; r < 3 && state.phase !== 'GAME_OVER'; r++) {
      state = simulateFullRound(state, players, { alwaysInterceptCorrectly: r >= 1 });
      if (state.phase === 'ROUND_REVEAL') {
        state = reduceCipherAction(state, { type: 'NEXT_CIPHER_ROUND' }, players);
      }
    }
    expect(state.phase).toBe('GAME_OVER');
  });

  it('completes all-bot 4v4 games cleanly', () => {
    const players: Player[] = [
      makePlayer('w1', 'white', { isBot: true, botType: 'gemini' }),
      makePlayer('w2', 'white', { isBot: true, botType: 'local' }),
      makePlayer('b1', 'black', { isBot: true, botType: 'gemini' }),
      makePlayer('b2', 'black', { isBot: true, botType: 'chaos' })
    ];

    let state = initCipherGameState(players, 'voting');
    state = simulateFullRound(state, players, { alwaysDecryptWrong: true });
    expect(state.phase).toBe('ROUND_REVEAL');
    expect(state.whiteTeam.miscommunicationTokens).toBe(1);
    expect(state.blackTeam.miscommunicationTokens).toBe(1);

    state = reduceCipherAction(state, { type: 'NEXT_CIPHER_ROUND' }, players);
    state = simulateFullRound(state, players, { alwaysDecryptWrong: true });
    expect(state.phase).toBe('GAME_OVER');
    expect(state.winner).toBeTruthy();
  });

  it('handles multi-human majority vote tie and retry without stalling', () => {
    const players: Player[] = [
      makePlayer('w-enc', 'white'),
      makePlayer('w-g1', 'white'),
      makePlayer('w-g2', 'white'),
      makePlayer('b-enc', 'black'),
      makePlayer('b-g1', 'black')
    ];

    let state = initCipherGameState(players, 'voting');
    state = reduceCipherAction(
      state,
      { type: 'SUBMIT_CLUES', team: 'white', clues: ['a', 'b', 'c'] },
      players
    );
    expect(state.phase).toBe('DECRYPTING');

    // Intentional tie between w-g1 and w-g2
    state = reduceCipherAction(
      state,
      { type: 'SUBMIT_DECRYPT_GUESS', team: 'white', voterId: 'w-g1', guess: [1, 2, 3] },
      players
    );
    state = reduceCipherAction(
      state,
      { type: 'SUBMIT_DECRYPT_GUESS', team: 'white', voterId: 'w-g2', guess: [3, 2, 1] },
      players
    );
    expect(state.parallelTurns?.white.decryptTie).toBe(true);
    expect(state.parallelTurns?.white.decryptGuess).toBeUndefined();
    expect(state.parallelTurns?.white.decryptTiedVotes).toEqual({
      'w-g1': [1, 2, 3],
      'w-g2': [3, 2, 1]
    });

    // Retry with agreement -> resolves immediately
    state = reduceCipherAction(
      state,
      { type: 'SUBMIT_DECRYPT_GUESS', team: 'white', voterId: 'w-g1', guess: [1, 2, 3] },
      players
    );
    state = reduceCipherAction(
      state,
      { type: 'SUBMIT_DECRYPT_GUESS', team: 'white', voterId: 'w-g2', guess: [1, 2, 3] },
      players
    );
    expect(state.parallelTurns?.white.decryptTie).toBe(false);
    expect(state.parallelTurns?.white.decryptSuccess).toBeDefined();
  });
});
