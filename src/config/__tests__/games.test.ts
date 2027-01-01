import { describe, it, expect, beforeEach } from 'vitest';
import {
  GAME_IDS,
  GAME_THEMES,
  STRATEGY_PERSONALITIES,
  getLaunchIssue,
  getStrategyPersonalityMeta,
  loadSavedBotProfiles,
  loadSavedStrategyBots,
  partitionPlayersForGame,
  saveBotProfileOverride,
  saveStrategyBotsForGame
} from '../games';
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

  it('defines distinct themes and strategy personality metadata for all 6 games', () => {
    expect(GAME_IDS).toHaveLength(6);
    for (const id of GAME_IDS) {
      expect(GAME_THEMES[id].headerBg).toBeTruthy();
      expect(GAME_THEMES[id].rulesHint).toBeTruthy();
    }
    const icons = new Set(STRATEGY_PERSONALITIES.map((p) => p.icon));
    expect(icons.size).toBe(STRATEGY_PERSONALITIES.length);
    expect(getStrategyPersonalityMeta('conservative').defaultName).toBe('Conservative Bot');
  });
});

describe('strategy bot localStorage persistence', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k)
    };
  });

  it('saves and loads customized personality profiles and game rosters', () => {
    saveBotProfileOverride('conservative', {
      name: 'Bunker Bob',
      avatar: '🐢',
      color: '#2b5b6c'
    });
    expect(loadSavedBotProfiles().conservative).toEqual({
      name: 'Bunker Bob',
      avatar: '🐢',
      color: '#2b5b6c'
    });

    saveStrategyBotsForGame('bidding_war', [
      { name: 'Bunker Bob', avatar: '🐢', color: '#2b5b6c', personality: 'conservative' },
      { name: 'Major Bluff', avatar: '⚔️', color: '#b45309', personality: 'aggressive' }
    ]);
    expect(loadSavedStrategyBots('bidding_war')).toHaveLength(2);
    expect(loadSavedStrategyBots('poison_pill')).toHaveLength(0);
  });
});
