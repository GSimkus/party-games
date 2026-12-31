import { describe, expect, it } from 'vitest';
import { Player } from '../../types/network';
import { downgradeOrphanedBots, getCanControlLobby, pickNextHostId } from '../handoffLogic';

function makePlayer(overrides: Partial<Player> & { id: string }): Player {
  return {
    name: overrides.id,
    avatar: '🧠',
    color: '#3f7e7d',
    role: 'player',
    isHost: false,
    connected: true,
    ...overrides
  };
}

describe('handoffLogic', () => {
  it('picks preferred surviving host first, else deterministically elects a human controller', () => {
    const players = [
      makePlayer({ id: 'host', isHost: true, role: 'spectator_tv' }),
      makePlayer({ id: 'p-b' }),
      makePlayer({ id: 'p-a' }),
      makePlayer({ id: 'bot-1', isBot: true, botType: 'chaos' })
    ];

    expect(pickNextHostId(players, 'host', 'p-b')).toBe('p-b');
    expect(pickNextHostId(players, 'host')).toBe('p-a');
    expect(pickNextHostId([players[0], players[3]], 'host')).toBeNull();
  });

  it('downgrades Gemini bots owned by departed host to chaos fallback', () => {
    const players = [
      makePlayer({ id: 'host', isHost: true }),
      makePlayer({ id: 'p2' }),
      makePlayer({ id: 'bot-g1', isBot: true, botType: 'gemini', botModel: 'gemini-4-hydrogen', ownerId: 'host', name: 'Helium' }),
      makePlayer({ id: 'bot-g2', isBot: true, botType: 'gemini', botModel: 'gemini-4-hydrogen', ownerId: 'p2', name: 'Neon' }),
      makePlayer({ id: 'bot-l1', isBot: true, botType: 'local', ownerId: 'host', name: 'Local AI' })
    ];

    const next = downgradeOrphanedBots(players, 'host');
    expect(next.find((p) => p.id === 'bot-g1')?.botType).toBe('chaos');
    expect(next.find((p) => p.id === 'bot-g1')?.botModel).toBeUndefined();
    expect(next.find((p) => p.id === 'bot-g2')?.botType).toBe('gemini');
    expect(next.find((p) => p.id === 'bot-l1')?.botType).toBe('local');
  });

  it('grants lobby control to first human controller when host is a TV display', () => {
    const tvHost = makePlayer({ id: 'tv', isHost: true, role: 'spectator_tv' });
    const p1 = makePlayer({ id: 'p1' });
    const p2 = makePlayer({ id: 'p2' });
    const players = [tvHost, p1, p2];

    expect(getCanControlLobby(players, tvHost, true)).toBe(true);
    expect(getCanControlLobby(players, p1, false)).toBe(true);
    expect(getCanControlLobby(players, p2, false)).toBe(false);
  });
});
