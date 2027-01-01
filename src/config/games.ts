import { GameId, Player, StrategyBotPersonality } from '../types/network';

export type GameBotKind = 'llm' | 'strategy';

export interface GameMeta {
  id: GameId;
  name: string;
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  idealMin: number;
  usesTeams: boolean;
  botKind: GameBotKind;
}

export const STRATEGY_PERSONALITIES: Array<{
  id: StrategyBotPersonality;
  label: string;
  blurb: string;
}> = [
  { id: 'balanced', label: 'Balanced', blurb: 'Plays near true odds & expected value' },
  { id: 'aggressive', label: 'Aggressive', blurb: 'Overbids, fakes high & pushes wars' },
  { id: 'conservative', label: 'Conservative', blurb: 'Plays safe, passes early & waits for traps' },
  { id: 'chaos', label: 'Chaos', blurb: 'Unpredictable bluffs & wide swings' }
];

export const GAME_META: Record<GameId, GameMeta> = {
  spectrum: {
    id: 'spectrum',
    name: 'Spectrum',
    tagline: 'Analog dial clue & guessing game',
    minPlayers: 2,
    maxPlayers: 12,
    idealMin: 3,
    usesTeams: false,
    botKind: 'llm'
  },
  cipher: {
    id: 'cipher',
    name: 'Cipher',
    tagline: 'Two-team codebreaking & intercept',
    minPlayers: 2,
    maxPlayers: 12,
    idealMin: 4,
    usesTeams: true,
    botKind: 'llm'
  },
  sketch: {
    id: 'sketch',
    name: 'Pass the Picture',
    tagline: 'Pass-and-draw chains & Doodle-Lie bluffs',
    minPlayers: 2,
    maxPlayers: 10,
    idealMin: 3,
    usesTeams: false,
    botKind: 'llm'
  },
  bidding_war: {
    id: 'bidding_war',
    name: 'Bidding War',
    tagline: '2P sum-bidding duel & 4-card war',
    minPlayers: 2,
    maxPlayers: 2,
    idealMin: 2,
    usesTeams: false,
    botKind: 'strategy'
  },
  cancel_out: {
    id: 'cancel_out',
    name: 'Cancel-Out',
    tagline: 'Co-op 1-word hints • dupes drop',
    minPlayers: 2,
    maxPlayers: 8,
    idealMin: 3,
    usesTeams: false,
    botKind: 'llm'
  },
  poison_pill: {
    id: 'poison_pill',
    name: 'Poison Pill',
    tagline: 'Bluff-and-flip • dodge the trap',
    minPlayers: 2,
    maxPlayers: 6,
    idealMin: 3,
    usesTeams: false,
    botKind: 'strategy'
  }
};

/**
 * Splits players into active seats (up to GAME_META[gameId].maxPlayers)
 * and overflow spectators (never silently dropped!).
 * Humans keep priority over bots when seats are tight.
 */
export function partitionPlayersForGame(
  players: Player[],
  gameId: GameId
): { activeSeats: Player[]; overflowSpectators: Player[]; tvDisplays: Player[] } {
  const meta = GAME_META[gameId];
  const tvDisplays = players.filter((p) => p.role === 'spectator_tv');
  const playable = players.filter(
    (p) => p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot)
  );
  // Humans get seat priority before bots if room is over cap
  const humans = playable.filter((p) => !p.isBot);
  const bots = playable.filter((p) => !!p.isBot);
  const prioritized = [...humans, ...bots];

  return {
    activeSeats: prioritized.slice(0, meta.maxPlayers),
    overflowSpectators: prioritized.slice(meta.maxPlayers),
    tvDisplays
  };
}

export function getLaunchIssue(
  players: Player[],
  gameId: GameId
): { blocking: boolean; message: string } | null {
  const meta = GAME_META[gameId];
  const { activeSeats, overflowSpectators } = partitionPlayersForGame(players, gameId);

  if (activeSeats.length < meta.minPlayers) {
    return {
      blocking: true,
      message: `${meta.name} needs at least ${meta.minPlayers} player${meta.minPlayers === 1 ? '' : 's'} (or bots).`
    };
  }

  if (meta.usesTeams) {
    const white = activeSeats.filter((p) => (p.team || 'white') === 'white').length;
    const black = activeSeats.filter((p) => p.team === 'black').length;
    if (white === 0 || black === 0) {
      return {
        blocking: true,
        message: 'Assign at least 1 player (or bot) to both White and Black teams.'
      };
    }
  }

  if (overflowSpectators.length > 0) {
    return {
      blocking: false,
      message: `${overflowSpectators.length} extra player${overflowSpectators.length === 1 ? '' : 's'} will spectate (${meta.name} max ${meta.maxPlayers}).`
    };
  }

  if (activeSeats.length < meta.idealMin) {
    return {
      blocking: false,
      message: `${meta.name} plays best with ${meta.idealMin}+ players.`
    };
  }

  return null;
}

export function cycleStrategyPersonality(
  current?: StrategyBotPersonality
): StrategyBotPersonality {
  const order: StrategyBotPersonality[] = ['balanced', 'aggressive', 'conservative', 'chaos'];
  const idx = order.indexOf(current || 'balanced');
  return order[(idx + 1) % order.length];
}
