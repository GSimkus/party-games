import { describe, it, expect } from 'vitest';
import { evaluateTurnOutcome, initTeamState, getNextEncryptorId, initCipherGameState } from '../cipherLogic';
import { RoundTurn } from '../../../types/cipher';
import { Player } from '../../../types/network';

describe('Cipher (Decrypto) Game Logic', () => {
  it('correctly records clues in the team clue history', () => {
    const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
    const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);

    const turn: RoundTurn = {
      team: 'white',
      encryptorId: 'alice',
      secretCode: [2, 4, 1],
      clues: ['Night', 'Wheels', 'Fruit'],
      interceptGuess: [2, 3, 1], // Wrong intercept
      decryptGuess: [2, 4, 1]    // Correct decrypt
    };

    const outcome = evaluateTurnOutcome(turn, whiteState, blackState);

    expect(outcome.updatedWhite.clueHistory[2]).toContain('Night');
    expect(outcome.updatedWhite.clueHistory[4]).toContain('Wheels');
    expect(outcome.updatedWhite.clueHistory[1]).toContain('Fruit');
    expect(outcome.interceptSuccess).toBe(false);
    expect(outcome.decryptSuccess).toBe(true);
    expect(outcome.updatedBlack.interceptionTokens).toBe(0);
    expect(outcome.updatedWhite.miscommunicationTokens).toBe(0);
  });

  it('awards an interception token to opponents when code is correctly intercepted', () => {
    const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
    const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);

    const turn: RoundTurn = {
      team: 'white',
      encryptorId: 'alice',
      secretCode: [3, 1, 4],
      clues: ['Water', 'Fruit', 'Two wheels'],
      interceptGuess: [3, 1, 4], // Opponents nailed it!
      decryptGuess: [3, 1, 4]
    };

    const outcome = evaluateTurnOutcome(turn, whiteState, blackState);
    expect(outcome.interceptSuccess).toBe(true);
    expect(outcome.updatedBlack.interceptionTokens).toBe(1);
    expect(outcome.updatedWhite.miscommunicationTokens).toBe(0);
  });

  it('awards a miscommunication token to active team when teammates fail decrypt', () => {
    const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
    const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);

    const turn: RoundTurn = {
      team: 'white',
      encryptorId: 'alice',
      secretCode: [3, 1, 4],
      clues: ['Water', 'Fruit', 'Two wheels'],
      interceptGuess: [1, 2, 3], // Opponent missed
      decryptGuess: [3, 2, 4]    // Teammate guessed wrong slot 2 instead of 1!
    };

    const outcome = evaluateTurnOutcome(turn, whiteState, blackState);
    expect(outcome.decryptSuccess).toBe(false);
    expect(outcome.updatedWhite.miscommunicationTokens).toBe(1);
  });

  it('triggers win condition when a team earns 2 interception tokens', () => {
    const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
    const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);
    blackState.interceptionTokens = 1; // Already had 1 token

    const turn: RoundTurn = {
      team: 'white',
      encryptorId: 'alice',
      secretCode: [1, 2, 3],
      clues: ['Pie', 'Crater', 'Stream'],
      interceptGuess: [1, 2, 3], // Black team intercepts second token!
      decryptGuess: [1, 2, 3]
    };

    const outcome = evaluateTurnOutcome(turn, whiteState, blackState);
    expect(outcome.updatedBlack.interceptionTokens).toBe(2);
    expect(outcome.winner).toBe('black');
  });

  it('triggers loss condition when a team earns 2 miscommunication tokens', () => {
    const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
    const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);
    whiteState.miscommunicationTokens = 1; // Already had 1 token

    const turn: RoundTurn = {
      team: 'white',
      encryptorId: 'alice',
      secretCode: [1, 2, 3],
      clues: ['Red', 'Space', 'Flow'],
      interceptGuess: [4, 1, 2],
      decryptGuess: [1, 4, 3] // Teammates fail second time!
    };

    const outcome = evaluateTurnOutcome(turn, whiteState, blackState);
    expect(outcome.updatedWhite.miscommunicationTokens).toBe(2);
    expect(outcome.winner).toBe('black'); // Opponent wins because White had 2 miscommunications
  });

  it('deduplicates clue text in team clueHistory', () => {
    const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
    const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);

    // Pre-populate with 'Night' in slot 2
    whiteState.clueHistory[2] = ['Night'];

    const turn: RoundTurn = {
      team: 'white',
      encryptorId: 'alice',
      secretCode: [2, 4, 1],
      clues: ['Night', 'Wheels', 'Fruit'], // 'Night' is already in slot 2
      interceptGuess: [2, 3, 1],
      decryptGuess: [2, 4, 1]
    };

    const outcome = evaluateTurnOutcome(turn, whiteState, blackState);
    // Should still only have 'Night' once in slot 2
    expect(outcome.updatedWhite.clueHistory[2].filter(c => c === 'Night')).toHaveLength(1);
    expect(outcome.updatedWhite.clueHistory[4]).toContain('Wheels');
  });

  it('is idempotent when turn has already been evaluated', () => {
    const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
    const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);

    const evaluatedTurn: RoundTurn = {
      team: 'white',
      encryptorId: 'alice',
      secretCode: [3, 1, 4],
      clues: ['Water', 'Fruit', 'Two wheels'],
      interceptGuess: [3, 1, 4],
      decryptGuess: [3, 1, 4],
      interceptSuccess: true,
      decryptSuccess: true
    };

    const outcome = evaluateTurnOutcome(evaluatedTurn, whiteState, blackState);
    // Tokens should NOT be re-incremented
    expect(outcome.updatedBlack.interceptionTokens).toBe(0);
    expect(outcome.updatedWhite.miscommunicationTokens).toBe(0);
    expect(outcome.interceptSuccess).toBe(true);
    expect(outcome.decryptSuccess).toBe(true);
  });

  describe('Clue-Giver (Encryptor) Rotation', () => {
    const createPlayer = (id: string, team: 'white' | 'black', isBot = false): Player => ({
      id,
      name: id,
      avatar: '👤',
      color: '#fff',
      role: 'player',
      team,
      isHost: id === 'alice',
      connected: true,
      isBot
    });

    it('rotates through teammates in round-robin sequence', () => {
      const players = [
        createPlayer('alice', 'white'),
        createPlayer('bob', 'white'),
        createPlayer('charlie', 'white')
      ];

      // Initial / first round for White
      const first = getNextEncryptorId(players, 'white');
      expect(first).toBe('alice');

      // Round 2 for White
      const second = getNextEncryptorId(players, 'white', 'alice');
      expect(second).toBe('bob');

      // Round 3 for White
      const third = getNextEncryptorId(players, 'white', 'bob');
      expect(third).toBe('charlie');

      // Round 4 for White (wraps back to first)
      const fourth = getNextEncryptorId(players, 'white', 'charlie');
      expect(fourth).toBe('alice');
    });

    it('alternates back and forth for a 2-player team (human + bot)', () => {
      const players = [
        createPlayer('human-alice', 'white', false),
        createPlayer('bot-rando', 'white', true)
      ];

      const r1 = getNextEncryptorId(players, 'white');
      expect(r1).toBe('human-alice');

      const r2 = getNextEncryptorId(players, 'white', 'human-alice');
      expect(r2).toBe('bot-rando');

      const r3 = getNextEncryptorId(players, 'white', 'bot-rando');
      expect(r3).toBe('human-alice');
    });

    it('stays on the same player for a solo 1-player team', () => {
      const players = [createPlayer('solo-alice', 'white')];

      const r1 = getNextEncryptorId(players, 'white');
      expect(r1).toBe('solo-alice');

      const r2 = getNextEncryptorId(players, 'white', 'solo-alice');
      expect(r2).toBe('solo-alice');
    });

    it('gracefully falls back to first teammate if previous encryptor left or disconnected', () => {
      const players = [
        createPlayer('alice', 'white'),
        createPlayer('bob', 'white')
      ];

      // 'former-player' is no longer in the team list
      const next = getNextEncryptorId(players, 'white', 'former-player');
      expect(next).toBe('alice');
    });

    it('initializes cipher state with first White player as encryptor and records lastEncryptorId', () => {
      const players = [
        createPlayer('alice', 'white'),
        createPlayer('bob', 'white'),
        createPlayer('dave', 'black')
      ];

      const state = initCipherGameState(players);
      expect(state.currentTurn?.encryptorId).toBe('alice');
      expect(state.whiteTeam.lastEncryptorId).toBe('alice');
      expect(state.blackTeam.lastEncryptorId).toBeUndefined();
    });
  });
});
