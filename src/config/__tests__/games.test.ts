import { describe, it, expect } from 'vitest';
import { getLaunchIssue, partitionPlayersForGame } from '../games';
import { Player } from '../../types/network';

function makePlayer(id: string, opts: Partial<Player> = {}): Player {
  return {
    id,
    name: id,
    avatar: '👤',
    color: '#fff',
    role: opts.role || 'player',
    team: opts.team || 'white',
    isHost: !!opts.isHost,
    connected: true,
    isBot: !!opts.isBot
  };
}

describe('GAME_META & lobby seating rules', () => {
  it('caps Bidding War at 2 active seats, prioritizing humans and pushing extras to spectate', () => {
    const players = [
      makePlayer('tv', { role: 'spectator_tv', isHost: true }),
      makePlayer('bot-1', { isBot: true }),
      makePlayer('h1'),
      makePlayer('h2'),
      makePlayer('h3')
    ];

    const { activeSeats, overflowSpectators, tvDisplays } = partitionPlayersForGame(players, 'bidding_war');
    expect(tvDisplays.map((p) => p.id)).toEqual(['tv']);
    expect(activeSeats.map((p) => p.id)).toEqual(['h1', 'h2']);
    expect(overflowSpectators.map((p) => p.id)).toEqual(['h3', 'bot-1']);

    const issue = getLaunchIssue(players, 'bidding_war');
    expect(issue?.blocking).toBe(false);
    expect(issue?.message).toContain('will spectate');
  });

  it('blocks Cipher launch when one team is empty', () => {
    const players = [
      makePlayer('h1', { team: 'white' }),
      makePlayer('h2', { team: 'white' })
    ];
    const issue = getLaunchIssue(players, 'cipher');
    expect(issue?.blocking).toBe(true);
    expect(issue?.message).toContain('White and Black');
  });

  it('blocks games with fewer than minPlayers', () => {
    const players = [makePlayer('h1')];
    expect(getLaunchIssue(players, 'poison_pill')?.blocking).toBe(true);
    expect(getLaunchIssue(players, 'bidding_war')?.blocking).toBe(true);
  });
});
