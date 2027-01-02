import { SketchMode } from './sketch';
import { SketchPromptCategory } from '../games/sketch/sketchPrompts';
import { ThinkingPreference } from '../services/geminiPresets';

export type GameId = 'spectrum' | 'cipher' | 'sketch' | 'bidding_war' | 'cancel_out' | 'poison_pill';

export type CipherConsensusMode = 'rotating' | 'voting';

export type PlayerRole = 'player' | 'spectator_tv';

export type TeamId = 'white' | 'black';

export type BotType = 'gemini' | 'chaos' | 'local' | 'strategy';

export type StrategyBotPersonality = 'balanced' | 'aggressive' | 'conservative' | 'chaos';

export interface Player {
  id: string; // Active PeerJS connection ID
  clientId?: string; // Stable per-device ID used to resume seats across refreshes/reconnects/handoffs
  name: string;
  avatar: string; // Emoji
  color: string; // Hex or tailwind color
  role: PlayerRole;
  team?: TeamId;
  isHost: boolean;
  connected: boolean;
  ready?: boolean;
  ping?: number;
  isBot?: boolean;
  botType?: BotType;
  botPersonality?: StrategyBotPersonality;
  botModel?: string;
  botCreativeModel?: string;
  botThinkingLevel?: ThinkingPreference;
  ownerId?: string; // Peer ID of the device that added/owns this bot (drives BYOK Gemini calls)
  systemPrompt?: string;
  traceConsent?: boolean; // Explicit opt-in to record anonymized Sketch traces for offline dataset export
  traceOptOut?: boolean; // Individual opt-out when room-level trace collection is enabled
}

export type PlayerProfile = Omit<Player, 'id' | 'connected' | 'isHost'>;

export type RoomStatus = 'lobby' | 'playing' | 'paused';

export interface RoomSettings {
  gameId: GameId;
  blindGuessing: boolean; // Spectrum: whether players only see their own needle until reveal
  roundTimerSeconds: number; // 0 = disabled
  pointsToWin: number;
  sketchMode?: SketchMode; // Sketch: pass_and_bluff | pass_the_picture | doodle_lie
  sketchDecks?: SketchPromptCategory[]; // Sketch: subset of prompt categories (undefined = all)
  cipherConsensusMode?: CipherConsensusMode; // Cipher: rotating (default) | voting
  cancelOutRounds?: number; // Cancel-Out: undefined = auto (max(4, players * 2))
  cancelOutDeck?: 'easy' | 'standard'; // Cancel-Out: concrete everyday words (easy) vs spicy/abstract (standard)
  biddingWarAnimateFlips?: boolean; // Bidding War: default true
  lobbyStage?: 'pick' | 'setup'; // Syncs Display & Player Lobby between Stage 1 (game picker) and Stage 2 (setup)
  displayMusicMuted?: boolean; // Allows Lobby Controller / Host to mute Spectator Display music remotely
  collectTraces?: boolean; // Room-level anonymized Sketch drawing capture (saved in host localStorage, individual opt-out supported)
}

export interface NetworkEnvelope<T = unknown> {
  type: string;
  senderId: string;
  timestamp: number;
  payload: T;
}

// Peer-to-peer message protocol definitions
export type PeerMessage =
  | { type: 'JOIN_REQUEST'; player: Player }
  | { type: 'JOIN_ACCEPTED'; roomState: any; assignedId: string }
  | { type: 'ROOM_UPDATE'; roomState: any }
  | { type: 'PLAYER_DISCONNECTED'; playerId: string }
  | { type: 'LEAVE_ROOM'; playerId: string }
  | { type: 'HEARTBEAT'; timestamp: number }
  | { type: 'HEARTBEAT_ACK'; timestamp: number }
  | { type: 'GAME_ACTION'; action: any }
  | { type: 'KICK_PLAYER'; playerId: string }
  | { type: 'KICK'; reason: string };
