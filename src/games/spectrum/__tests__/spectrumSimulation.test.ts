import { describe, it, expect } from 'vitest';
import {
  evaluateRoundScores,
  generateRandomTarget,
  initSpectrumGameState
} from '../spectrumLogic';
import { Player } from '../../../types/network';

function makePlayer(id: string, opts: Partial<Player> = {}): Player {
  return {
    id,
    name: opts.name || id,
    avatar: opts.avatar || '🎯',
    color: opts.color || '#fff',
    role: opts.role || 'player',
    team: 'white',
    isHost: !!opts.isHost,
    connected: opts.connected ?? true,
    isBot: !!opts.isBot,
    botType: opts.botType
  };
}

describe('Spectrum Autonomous Simulation', () => {
  it('never picks Spectator Display (spectator_tv) as clue-giver and plays 6 rounds cleanly', () => {
    const players = [
      makePlayer('tv-host', { role: 'spectator_tv', isHost: true, name: 'Spectator Display' }),
      makePlayer('human-1', { name: 'Human' }),
      makePlayer('gem-1', { isBot: true, botType: 'gemini', name: 'Gemini Bot' }),
      makePlayer('loc-1', { isBot: true, botType: 'local', name: 'Local Bot' })
    ];

    const playable = players.filter(p => p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot));
    const totalRounds = Math.max(6, playable.length * 2);

    let state = initSpectrumGameState(players);
    expect(state.currentClueGiverId).not.toBe('tv-host');
    expect(state.currentClueGiverId).toBe('human-1');

    for (let r = 1; r <= totalRounds; r++) {
      const guessers = playable.filter(p => p.id !== state.currentClueGiverId);
      const guesses = Object.fromEntries(
        guessers.map((g, i) => [
          g.id,
          {
            playerId: g.id,
            guess: Math.max(0, Math.min(100, state.secretTarget + (i === 0 ? 0 : 12))),
            lockedIn: true,
            reasoning: 'sim'
          }
        ])
      );

      const roundScore = evaluateRoundScores({
        ...state,
        clue: `clue-r${r}`,
        guesses
      });

      expect(roundScore.clueGiverId).not.toBe('tv-host');
      expect(roundScore.guesserPoints[guessers[0].id]).toBeGreaterThanOrEqual(4);

      const nextScores = { ...state.scores };
      Object.entries(roundScore.guesserPoints).forEach(([pid, pts]) => {
        nextScores[pid] = (nextScores[pid] || 0) + pts;
      });
      nextScores[roundScore.clueGiverId] =
        (nextScores[roundScore.clueGiverId] || 0) + roundScore.clueGiverPoints;

      const nextGiverIdx = (playable.findIndex(p => p.id === state.currentClueGiverId) + 1) % playable.length;
      state = {
        ...state,
        roundNumber: r + 1,
        currentClueGiverId: playable[nextGiverIdx].id,
        secretTarget: generateRandomTarget(),
        guesses: {},
        scores: nextScores,
        roundHistory: [...state.roundHistory, roundScore]
      };
    }

    expect(state.roundHistory).toHaveLength(totalRounds);
    expect(state.scores['tv-host'] || 0).toBe(0);
    expect(playable.every(p => state.scores[p.id] > 0)).toBe(true);
  });

  it('picks an all-bot clue-giver even when bots have connected=false and host is TV Display', () => {
    const players = [
      makePlayer('tv-host', { role: 'spectator_tv', isHost: true, connected: true }),
      makePlayer('bot-1', { isBot: true, botType: 'local', connected: false }),
      makePlayer('bot-2', { isBot: true, botType: 'gemini', connected: false })
    ];

    const state = initSpectrumGameState(players);
    expect(state.currentClueGiverId).toBe('bot-1');
  });
});
