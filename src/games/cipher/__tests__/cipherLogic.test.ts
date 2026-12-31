import { describe, it, expect } from 'vitest';
import {
  evaluateTurnOutcome,
  initTeamState,
  getNextEncryptorId,
  initCipherGameState,
  getUnusedSlot,
  getEligibleVoters,
  tallyVotes,
  evaluateInterceptOnly,
  evaluateDecryptOnly,
  initParallelRoundTurns
} from '../cipherLogic';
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

    it('initializes cipher state with parallel turns for both teams in Round 1', () => {
      const players = [
        createPlayer('alice', 'white'),
        createPlayer('bob', 'white'),
        createPlayer('dave', 'black')
      ];

      const state = initCipherGameState(players);
      expect(state.parallelTurns?.white.encryptorId).toBe('alice');
      expect(state.parallelTurns?.black.encryptorId).toBe('dave');
      expect(state.whiteTeam.lastEncryptorId).toBe('alice');
      expect(state.blackTeam.lastEncryptorId).toBe('dave');
    });

    it('never assigns a spectator_tv (Living Room TV) as encryptor even when it is players[0]', () => {
      const tv: Player = {
        id: 'tv-1',
        name: 'Living Room TV',
        avatar: '📺',
        color: '#000',
        role: 'spectator_tv',
        team: 'white',
        isHost: true,
        connected: true,
        isBot: false
      };
      const players = [tv, createPlayer('alice', 'white'), createPlayer('bot-1', 'black', true)];

      expect(getNextEncryptorId(players, 'white')).toBe('alice');
      expect(getNextEncryptorId(players, 'black')).toBe('bot-1');
    });

    it('falls back to another playable player rather than spectator_tv when a team is empty', () => {
      const tv: Player = {
        id: 'tv-1',
        name: 'Living Room TV',
        avatar: '📺',
        color: '#000',
        role: 'spectator_tv',
        team: 'white',
        isHost: true,
        connected: true,
        isBot: false
      };
      const players = [tv, createPlayer('alice', 'white')];

      expect(getNextEncryptorId(players, 'black')).toBe('alice');
    });
  });

  describe('Non-target slot, Majority Voting & Parallel Turn Evaluation', () => {
    const createPlayer = (
      id: string,
      team: 'white' | 'black',
      isBot = false,
      botType?: 'chaos' | 'local' | 'gemini'
    ): Player => ({
      id,
      name: id,
      avatar: '👤',
      color: '#fff',
      role: 'player',
      team,
      isHost: false,
      connected: true,
      isBot,
      botType
    });

    it('returns the unused 4th keyword slot', () => {
      expect(getUnusedSlot([1, 2, 3])).toBe(4);
      expect(getUnusedSlot([2, 4, 1])).toBe(3);
      expect(getUnusedSlot([3, 4, 2])).toBe(1);
      expect(getUnusedSlot([1, 4, 3])).toBe(2);
    });

    it('uses Human Absolute Override and single lead bot in getEligibleVoters', () => {
      const players = [
        createPlayer('h1', 'white', false),
        createPlayer('h2', 'white', false),
        createPlayer('b-w', 'white', true, 'gemini'),
        createPlayer('b-b1', 'black', true, 'chaos'),
        createPlayer('b-b2', 'black', true, 'gemini')
      ];

      expect(getEligibleVoters(players, 'white', 'intercept').map(p => p.id)).toEqual(['h1', 'h2']);
      expect(getEligibleVoters(players, 'white', 'decrypt', 'h1').map(p => p.id)).toEqual(['h2']);
      expect(getEligibleVoters(players, 'black', 'intercept').map(p => p.id)).toEqual(['b-b2']);
    });

    it('tallies majority votes and detects ties cleanly', () => {
      expect(tallyVotes({ h1: [1, 2, 3] }, ['h1', 'h2']).status).toBe('pending');

      const tie = tallyVotes({ h1: [1, 2, 3], h2: [3, 2, 1] }, ['h1', 'h2']);
      expect(tie.status).toBe('tie');
      expect(tie.winner).toBeUndefined();

      const majority = tallyVotes(
        { h1: [1, 2, 3], h2: [3, 2, 1], h3: [1, 2, 3] },
        ['h1', 'h2', 'h3']
      );
      expect(majority.status).toBe('resolved');
      expect(majority.winner).toEqual([1, 2, 3]);
    });

    it('evaluates intercept immediately and triggers GAME_OVER before decrypt if 2nd token is earned', () => {
      const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
      const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);
      blackState.interceptionTokens = 1;

      const turn: RoundTurn = {
        team: 'white',
        encryptorId: 'alice',
        secretCode: [1, 2, 3],
        clues: ['Red', 'Sky', 'Water'],
        cluesSubmitted: true,
        interceptGuess: [1, 2, 3]
      };

      const res = evaluateInterceptOnly(turn, whiteState, blackState);
      expect(res.interceptSuccess).toBe(true);
      expect(res.updatedBlack.interceptionTokens).toBe(2);
      expect(res.winner).toBe('black');

      // Idempotent second call does not increment again
      const second = evaluateInterceptOnly(
        { ...turn, interceptSuccess: true },
        res.updatedWhite,
        res.updatedBlack
      );
      expect(second.updatedBlack.interceptionTokens).toBe(2);
    });

    it('evaluates decrypt separately, updates clueHistory once, and checks miscommunication loss', () => {
      const whiteState = initTeamState(['APPLE', 'MOON', 'RIVER', 'BICYCLE']);
      const blackState = initTeamState(['FIRE', 'COFFEE', 'CLOCK', 'MOUNTAIN']);
      whiteState.miscommunicationTokens = 1;

      const turn: RoundTurn = {
        team: 'white',
        encryptorId: 'alice',
        secretCode: [1, 2, 3],
        clues: ['Red', 'Sky', 'Water'],
        cluesSubmitted: true,
        decryptGuess: [1, 3, 2]
      };

      const res = evaluateDecryptOnly(turn, whiteState, blackState);
      expect(res.decryptSuccess).toBe(false);
      expect(res.updatedWhite.miscommunicationTokens).toBe(2);
      expect(res.updatedWhite.clueHistory[1]).toEqual(['Red']);
      expect(res.winner).toBe('black');
    });

    it('initializes parallel turns for both teams with rotated encryptors', () => {
      const players = [
        createPlayer('w1', 'white'),
        createPlayer('w2', 'white'),
        createPlayer('b1', 'black'),
        createPlayer('b2', 'black')
      ];
      const whiteState = { ...initTeamState(['A', 'B', 'C', 'D']), lastEncryptorId: 'w1' };
      const blackState = { ...initTeamState(['E', 'F', 'G', 'H']), lastEncryptorId: 'b1' };

      const res = initParallelRoundTurns(players, whiteState, blackState);
      expect(res.parallelTurns.white.encryptorId).toBe('w2');
      expect(res.parallelTurns.black.encryptorId).toBe('b2');
      expect(res.parallelTurns.white.cluesSubmitted).toBe(false);
      expect(res.parallelTurns.black.cluesSubmitted).toBe(false);
    });
  });
});
