import { describe, it, expect } from 'vitest';
import {
  buildChatMessage,
  canPlayerAccessThread,
  formatDecisionsRationale,
  getAllowedChatRecipients,
  isValidSuggestedGuess
} from '../cipherChat';
import {
  getActiveDesignatedGuesserId,
  initCipherGameState,
  reduceCipherAction
} from '../cipherLogic';
import { Player } from '../../../types/network';

function makePlayer(id: string, team: 'white' | 'black', opts: Partial<Player> = {}): Player {
  return {
    id,
    name: opts.name || id,
    avatar: '👤',
    color: '#fff',
    role: opts.role || 'player',
    team,
    isHost: !!opts.isHost,
    connected: opts.connected ?? true,
    isBot: !!opts.isBot,
    botType: opts.botType
  };
}

describe('Cipher Secret Team Chat ACL & Helpers', () => {
  const players: Player[] = [
    makePlayer('tv', 'white', { role: 'spectator_tv', isHost: true }),
    makePlayer('w-enc', 'white'),
    makePlayer('w-g1', 'white'),
    makePlayer('w-g2', 'white'),
    makePlayer('w-bot', 'white', { isBot: true, botType: 'gemini' }),
    makePlayer('b-enc', 'black'),
    makePlayer('b-g1', 'black')
  ];

  it('excludes opposing team, Spectator Display, and own encryptor from decrypt thread', () => {
    const state = initCipherGameState(players, 'rotating');
    expect(state.parallelTurns?.white.encryptorId).toBe('w-enc');

    const recipients = getAllowedChatRecipients(state, players, 'white', 'decrypt');
    expect(recipients).toEqual(['w-g1', 'w-g2']);
    expect(recipients).not.toContain('w-enc');
    expect(recipients).not.toContain('tv');
    expect(recipients).not.toContain('b-enc');
    expect(recipients).not.toContain('b-g1');
  });

  it('includes own encryptor on intercept thread while excluding opposing team and Spectator Display', () => {
    const state = initCipherGameState(players, 'rotating');
    const recipients = getAllowedChatRecipients(state, players, 'white', 'intercept');
    expect(recipients).toEqual(['w-enc', 'w-g1', 'w-g2']);
    expect(recipients).not.toContain('tv');
    expect(recipients).not.toContain('b-enc');
    expect(recipients).not.toContain('b-g1');
  });

  it('reveals archived threads only at GAME_OVER, never on ROUND_REVEAL', () => {
    const state = initCipherGameState(players, 'rotating');
    const blackPlayer = players.find(p => p.id === 'b-enc')!;
    expect(canPlayerAccessThread({ ...state, phase: 'DECRYPTING' }, blackPlayer, 'white', 'decrypt')).toBe(false);
    expect(canPlayerAccessThread({ ...state, phase: 'ROUND_REVEAL' }, blackPlayer, 'white', 'decrypt')).toBe(false);
    expect(canPlayerAccessThread({ ...state, phase: 'GAME_OVER' }, blackPlayer, 'white', 'decrypt')).toBe(true);
  });

  it('validates suggested guesses and sanitizes chat text', () => {
    expect(isValidSuggestedGuess([1, 2, 3])).toBe(true);
    expect(isValidSuggestedGuess([1, 1, 2])).toBe(false);
    expect(isValidSuggestedGuess([0, 2, 3])).toBe(false);
    expect(isValidSuggestedGuess([1, 2])).toBe(false);

    const msg = buildChatMessage({
      roundNumber: 2,
      team: 'white',
      kind: 'intercept',
      senderId: 'w-bot',
      senderName: 'Gemini Bot',
      isBot: true,
      text: '   a   lot   of   spaces   ' + 'x'.repeat(250),
      suggestedGuess: [3, 4, 2]
    });
    expect(msg).not.toBeNull();
    expect(msg!.text.length).toBe(200);
    expect(msg!.suggestedGuess).toEqual([3, 4, 2]);
  });

  it('formats Gemini Decisions probability maps into readable chat rationale', () => {
    const text = formatDecisionsRationale(
      ['Ocean', 'Bark', 'Frost'],
      [3, 4, 2],
      [
        { '3': 0.72, '1': 0.28 },
        { '4': 0.61, '2': 0.39 },
        { '2': 0.54, '4': 0.46 }
      ],
      (slot) => ({ 1: 'APPLE', 2: 'WINTER', 3: 'WHALE', 4: 'TREE' }[slot] || '')
    );
    expect(text).toContain('I lean [3-4-2]');
    expect(text).toContain('72%');
    expect(text).toContain('WHALE');
    expect(text).toContain('61%');
    expect(text).toContain('54%');
  });

  it('enforces designated rotating guesser and promotes fallback on disconnect', () => {
    let state = initCipherGameState(players, 'rotating');
    const whiteTurn = state.parallelTurns!.white;
    expect(whiteTurn.encryptorId).toBe('w-enc');
    expect(whiteTurn.decryptGuesserId).toBe('w-g1');

    state = reduceCipherAction(
      state,
      { type: 'SUBMIT_CLUES', team: 'white', clues: ['a', 'b', 'c'] },
      players
    );

    // Non-designated player (w-g2) is rejected in rotating mode
    const rejected = reduceCipherAction(
      state,
      { type: 'SUBMIT_DECRYPT_GUESS', team: 'white', voterId: 'w-g2', guess: [1, 2, 3] },
      players
    );
    expect(rejected.parallelTurns?.white.decryptGuess).toBeUndefined();

    // Disconnect w-g1 -> fallback promotes w-g2 cleanly
    const withDisconnect = players.map(p => (p.id === 'w-g1' ? { ...p, connected: false } : p));
    expect(getActiveDesignatedGuesserId(withDisconnect, 'white', 'decrypt', state.parallelTurns!.white)).toBe('w-g2');

    const accepted = reduceCipherAction(
      state,
      { type: 'SUBMIT_DECRYPT_GUESS', team: 'white', voterId: 'w-g2', guess: [1, 2, 3] },
      withDisconnect
    );
    expect(accepted.parallelTurns?.white.decryptSuccess).toBeDefined();
  });
});
