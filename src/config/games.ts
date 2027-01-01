import { GameId, Player, StrategyBotPersonality } from '../types/network';
import { APP_PROTOCOL } from './brand';

export type GameBotKind = 'llm' | 'strategy';

export interface StrategyPersonalityMeta {
  id: StrategyBotPersonality;
  label: string;
  defaultName: string;
  icon: string;
  color: string;
  blurb: string;
}

export interface GameThemeMeta {
  surfaceClass: string;
  headerBg: string;
  headerText: string;
  panelBg: string;
  panelBorder: string;
  accentBg: string;
  accentText: string;
  mutedText: string;
  isDark: boolean;
  rulesHint: string;
}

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

export const STRATEGY_PERSONALITIES: StrategyPersonalityMeta[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    defaultName: 'Balanced Bot',
    icon: '⚖️',
    color: '#3f7e7d',
    blurb: 'Plays near true odds & expected value'
  },
  {
    id: 'aggressive',
    label: 'Aggressive',
    defaultName: 'Aggressive Bot',
    icon: '⚔️',
    color: '#b45309',
    blurb: 'Overbids, fakes high & pushes wars'
  },
  {
    id: 'conservative',
    label: 'Conservative',
    defaultName: 'Conservative Bot',
    icon: '🛡️',
    color: '#2b5b6c',
    blurb: 'Plays safe, passes early & waits for traps'
  },
  {
    id: 'chaos',
    label: 'Chaos',
    defaultName: 'Chaos Bot',
    icon: '🎲',
    color: '#c83e2b',
    blurb: 'Unpredictable bluffs & wide swings'
  }
];

export const GAME_THEMES: Record<GameId, GameThemeMeta> = {
  spectrum: {
    surfaceClass: 'bg-[#f4ede0] text-[#1f2022] border-[#1f2022]',
    headerBg: 'bg-[#1f4d43]',
    headerText: 'text-[#faf6ec]',
    panelBg: 'bg-[#faf6ec]',
    panelBorder: 'border-[#1f2022]',
    accentBg: 'bg-[#d9a441]',
    accentText: 'text-[#1f2022]',
    mutedText: 'text-[#5b564b]',
    isDark: false,
    rulesHint: 'Give a one-concept clue to guide the team toward the hidden dial wedge.'
  },
  cipher: {
    surfaceClass: 'bg-[#1a1b19] text-[#f3ede0] border-[#f3ede0]',
    headerBg: 'bg-[#2a2c28]',
    headerText: 'text-[#f3ede0]',
    panelBg: 'bg-[#232521]',
    panelBorder: 'border-[#f3ede0]/70',
    accentBg: 'bg-[#c83e2b]',
    accentText: 'text-[#faf6ec]',
    mutedText: 'text-[#c5bdaa]',
    isDark: true,
    rulesHint: 'Two teams race to decode their own 3-digit codes while intercepting the opponent.'
  },
  sketch: {
    surfaceClass: 'bg-[#fffdf8] text-[#1f2022] border-[#2b5b6c]',
    headerBg: 'bg-[#2b5b6c]',
    headerText: 'text-[#faf6ec]',
    panelBg: 'bg-[#faf6ec]',
    panelBorder: 'border-[#2b5b6c]',
    accentBg: 'bg-[#d9a441]',
    accentText: 'text-[#1f2022]',
    mutedText: 'text-[#5b564b]',
    isDark: false,
    rulesHint: 'Draw, caption, and pass chains around the table — or bluff the final prompt.'
  },
  bidding_war: {
    surfaceClass: 'bg-[#3b4430] text-[#efe6cf] border-[#d4b26a]',
    headerBg: 'bg-[#262c1e]',
    headerText: 'text-[#d4b26a]',
    panelBg: 'bg-[#2f3626]',
    panelBorder: 'border-[#d4b26a]/75',
    accentBg: 'bg-[#d4b26a]',
    accentText: 'text-[#1a1f14]',
    mutedText: 'text-[#d9d0b8]/80',
    isDark: true,
    rulesHint: '2-player sum-bidding duel (A=1, J/Q/K=10). Counter-bid ≥2 away; exact ties trigger a 4-card War.'
  },
  cancel_out: {
    surfaceClass: 'bg-[#1f2738] text-[#fef3c7] border-[#f5c451]',
    headerBg: 'bg-[#161c29]',
    headerText: 'text-[#f5c451]',
    panelBg: 'bg-[#273147]',
    panelBorder: 'border-[#f5c451]/75',
    accentBg: 'bg-[#e05a47]',
    accentText: 'text-[#fef3c7]',
    mutedText: 'text-[#fde68a]/75',
    isDark: true,
    rulesHint: 'Co-op 1-word hints for the secret word. Duplicate hints cancel out and stay hidden from the guesser!'
  },
  poison_pill: {
    surfaceClass: 'bg-[#e9f2ee] text-[#1c2426] border-[#1c2426]',
    headerBg: 'bg-[#245953]',
    headerText: 'text-[#f4fbf8]',
    panelBg: 'bg-[#f8fcfa]',
    panelBorder: 'border-[#1c2426]',
    accentBg: 'bg-[#e0483e]',
    accentText: 'text-white',
    mutedText: 'text-[#425456]',
    isDark: false,
    rulesHint: 'Place capsules face-down, raise the flip bid, and dodge every player’s hidden Poison Pill.'
  }
};

export function getStrategyPersonalityMeta(
  personality?: StrategyBotPersonality
): StrategyPersonalityMeta {
  return (
    STRATEGY_PERSONALITIES.find((p) => p.id === (personality || 'balanced')) ||
    STRATEGY_PERSONALITIES[0]
  );
}

export interface SavedBotTemplate {
  name: string;
  avatar: string;
  color: string;
  personality: StrategyBotPersonality;
}

export type SavedBotProfilesMap = Partial<Record<StrategyBotPersonality, Omit<SavedBotTemplate, 'personality'>>>;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function loadSavedBotProfiles(): SavedBotProfilesMap {
  return safeReadJson<SavedBotProfilesMap>(APP_PROTOCOL.storageKeys.savedBotProfiles, {});
}

export function saveBotProfileOverride(
  personality: StrategyBotPersonality,
  profile: { name: string; avatar: string; color: string }
): void {
  const existing = loadSavedBotProfiles();
  existing[personality] = {
    name: profile.name.trim() || getStrategyPersonalityMeta(personality).defaultName,
    avatar: profile.avatar,
    color: profile.color
  };
  safeWriteJson(APP_PROTOCOL.storageKeys.savedBotProfiles, existing);
}

export function loadSavedStrategyBots(gameId: GameId): SavedBotTemplate[] {
  const all = safeReadJson<Partial<Record<GameId, SavedBotTemplate[]>>>(
    APP_PROTOCOL.storageKeys.savedStrategyBots,
    {}
  );
  const list = all[gameId];
  return Array.isArray(list) ? list : [];
}

export function saveStrategyBotsForGame(gameId: GameId, bots: SavedBotTemplate[]): void {
  const all = safeReadJson<Partial<Record<GameId, SavedBotTemplate[]>>>(
    APP_PROTOCOL.storageKeys.savedStrategyBots,
    {}
  );
  all[gameId] = bots;
  safeWriteJson(APP_PROTOCOL.storageKeys.savedStrategyBots, all);
}

export function clearSavedStrategyBotsForGame(gameId: GameId): void {
  const all = safeReadJson<Partial<Record<GameId, SavedBotTemplate[]>>>(
    APP_PROTOCOL.storageKeys.savedStrategyBots,
    {}
  );
  delete all[gameId];
  safeWriteJson(APP_PROTOCOL.storageKeys.savedStrategyBots, all);
}

export const GAME_IDS: GameId[] = [
  'spectrum',
  'cipher',
  'sketch',
  'bidding_war',
  'cancel_out',
  'poison_pill'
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
