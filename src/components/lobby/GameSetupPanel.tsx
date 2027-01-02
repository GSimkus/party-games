import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bot,
  Check,
  Cpu,
  Crown,
  Dices,
  EyeOff,
  Loader2,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  Tv,
  UserX,
  WifiOff,
  X
} from 'lucide-react';
import {
  BotType,
  GameId,
  Player,
  RoomSettings,
  StrategyBotPersonality,
  TeamId
} from '../../types/network';
import { SketchMode } from '../../types/sketch';
import { SKETCH_DECK_OPTIONS, SketchPromptCategory } from '../../games/sketch/sketchPrompts';
import { ThinkingPreference } from '../../services/geminiPresets';
import {
  GAME_META,
  GAME_THEMES,
  STRATEGY_PERSONALITIES,
  cycleStrategyPersonality,
  getLaunchIssue,
  getStrategyPersonalityMeta,
  loadSavedStrategyBots,
  partitionPlayersForGame
} from '../../config/games';
import { LocalBotState } from '../../services/localBotService';
import { EditBotModal } from './EditBotModal';

interface GameSetupPanelProps {
  gameId: GameId;
  players: Player[];
  localPlayer: Player | null;
  roomSettings: RoomSettings;
  isHost: boolean;
  canControlLobby: boolean;
  geminiApiKey: string;
  localBotState: LocalBotState;
  onChangeGame: () => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onAddBot: (
    type: BotType,
    team?: TeamId,
    model?: string,
    systemPrompt?: string,
    name?: string,
    creativeModel?: string,
    thinkingLevel?: ThinkingPreference,
    botPersonality?: StrategyBotPersonality
  ) => void;
  onRestoreSavedBots: (gameId: GameId) => void;
  onRemoveBot: (botId: string) => void;
  onUpdateBot: (
    botId: string,
    patch: Partial<Pick<Player, 'name' | 'avatar' | 'color' | 'botPersonality' | 'team'>>
  ) => void;
  onSetBotPersonality: (botId: string, personality: StrategyBotPersonality) => void;
  onSetPlayerTeam: (playerId: string, team: TeamId) => void;
  onUpdateLocalPlayer: (patch: Partial<Player>) => void;
  onPassHostTo: (playerId: string) => void;
  onKickPlayer: (playerId: string) => void;
  onOpenBotSettings: () => void;
  onOpenAddGeminiBot: () => void;
  onStartGame: () => void;
}

export const GameSetupPanel: React.FC<GameSetupPanelProps> = ({
  gameId,
  players,
  localPlayer,
  roomSettings,
  isHost,
  canControlLobby,
  geminiApiKey,
  localBotState,
  onChangeGame,
  onUpdateSettings,
  onAddBot,
  onRestoreSavedBots,
  onRemoveBot,
  onUpdateBot,
  onSetBotPersonality,
  onSetPlayerTeam,
  onUpdateLocalPlayer,
  onPassHostTo,
  onKickPlayer,
  onOpenBotSettings,
  onOpenAddGeminiBot,
  onStartGame
}) => {
  const [editingBot, setEditingBot] = useState<Player | null>(null);

  const meta = GAME_META[gameId];
  const theme = GAME_THEMES[gameId];
  const isStrategyGame = meta.botKind === 'strategy';
  const usesTeams = meta.usesTeams;

  const { activeSeats, overflowSpectators, tvDisplays } = partitionPlayersForGame(players, gameId);
  const overflowIds = new Set(overflowSpectators.map((p) => p.id));
  const rosterPlayers = players.filter((p) => p.role !== 'spectator_tv' || p.isBot);

  const playablePlayers = activeSeats;
  const leadControllerId =
    playablePlayers.find((p) => p.isHost && !p.isBot)?.id ||
    playablePlayers.find((p) => !p.isBot)?.id ||
    null;
  const isPlayerReadyOrController = (p: Player) =>
    p.isBot || !!p.ready || p.id === leadControllerId;
  const readyCount = playablePlayers.filter(isPlayerReadyOrController).length;
  const allReady = playablePlayers.length > 0 && readyCount === playablePlayers.length;
  const launchIssue = getLaunchIssue(players, gameId);
  const launchBlocked = !!launchIssue?.blocking;

  const savedBots = isStrategyGame ? loadSavedStrategyBots(gameId) : [];
  const hasCurrentBots = players.some((p) => p.isBot);

  const getBotBadge = (p: Player): string => {
    if (isStrategyGame || p.botType === 'strategy') {
      const pm = getStrategyPersonalityMeta(p.botPersonality || (p.botType === 'chaos' ? 'chaos' : 'balanced'));
      return `${pm.icon} ${pm.label.toUpperCase()}`;
    }
    if (p.botType === 'local') return 'LOCAL AI';
    if (p.botType === 'gemini') {
      return p.botModel ? p.botModel.replace(/^models\//, '').replace(/^gemini-/, '').toUpperCase() : 'GEMINI';
    }
    return 'CHAOS';
  };

  return (
    <>
      <section className={`rounded-xl border-[3px] shadow-[6px_6px_0_#0f100e] overflow-hidden ${theme.surfaceClass}`}>
        {/* Themed Stage 2 Header */}
        <div className={`px-4 md:px-6 py-4 flex items-center justify-between gap-3 flex-wrap border-b-[3px] ${theme.headerBg} ${theme.headerText} ${theme.panelBorder}`}>
          <div className="flex items-center gap-3 flex-wrap">
            {canControlLobby && (
              <button
                type="button"
                onClick={onChangeGame}
                className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-3 py-1.5 text-xs font-mono inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Games</span>
              </button>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-3xl md:text-4xl font-extrabold leading-none tracking-wider uppercase">
                  {meta.name}
                </h2>
                <span className={`stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-current`}>
                  {meta.minPlayers === meta.maxPlayers
                    ? `${meta.minPlayers} PLAYERS`
                    : `${meta.minPlayers}–${meta.maxPlayers} PLAYERS`}
                </span>
              </div>
              <p className="font-mono text-[11px] opacity-85 mt-1 max-w-2xl">
                {theme.rulesHint}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {tvDisplays.length > 0 && (
              <span className="stamp-badge text-[10px] px-2 py-0.5 border-[1.5px] border-current inline-flex items-center gap-1 opacity-90">
                <Tv className="w-3 h-3" />
                <span>Display Connected</span>
              </span>
            )}
            <span className="font-mono text-[10px] uppercase tracking-widest opacity-80">
              {canControlLobby ? (isHost ? 'Host Setup' : 'Room Leader Setup') : 'Waiting for Host'}
            </span>
          </div>
        </div>

        <div className="p-4 md:p-5 flex flex-col gap-4">
          {/* Controls Strip: Bots + Game-Specific Settings */}
          {canControlLobby && (
            <div className={`rounded-lg border-2 p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${theme.panelBg} ${theme.panelBorder}`}>
              {/* Bot Quick-Add */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`font-mono text-[10px] uppercase font-bold tracking-wider mr-1 ${theme.mutedText}`}>
                  Add Bot:
                </span>
                {isStrategyGame ? (
                  <>
                    {STRATEGY_PERSONALITIES.map((pers) => (
                      <button
                        key={pers.id}
                        type="button"
                        onClick={() =>
                          onAddBot(
                            'strategy',
                            'white',
                            undefined,
                            undefined,
                            undefined,
                            undefined,
                            undefined,
                            pers.id
                          )
                        }
                        className="btn-stamp bg-[#faf6ec] text-[#1f2022] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                        title={pers.blurb}
                      >
                        <Plus className="w-3 h-3" />
                        <span>{pers.icon}</span>
                        <span>{pers.label}</span>
                      </button>
                    ))}
                    {savedBots.length > 0 && !hasCurrentBots && (
                      <button
                        type="button"
                        onClick={() => onRestoreSavedBots(gameId)}
                        className="btn-stamp bg-[#d9a441] text-[#1f2022] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                        title="Restore your last saved bot setup for this game"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore Saved ({savedBots.length})</span>
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onAddBot('chaos')}
                      className="btn-stamp bg-[#fceae7] text-[#8d2416] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                      title="Add Chaos Bot (Guess Goblin)"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <Dices className="w-3.5 h-3.5" />
                      <span>Chaos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddBot('local')}
                      className="btn-stamp bg-[#e8f2ee] text-[#1f4d43] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                      title="Add Free On-Device Local AI Bot (bge-small, ~33 MB cached once)"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <Cpu className="w-3.5 h-3.5" />
                      <span>Local AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => (geminiApiKey ? onOpenAddGeminiBot() : onOpenBotSettings())}
                      className="btn-stamp bg-[#e5f0f2] text-[#1f3b45] px-2.5 py-1.5 text-xs font-mono inline-flex items-center gap-1"
                      title="Add Gemini LLM Bot"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <Bot className="w-3.5 h-3.5" />
                      <span>AI Bot</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenBotSettings}
                      className="btn-stamp bg-[#ede5d4] text-[#1f2022] p-1.5"
                      title="Bot & API Settings"
                      aria-label="Bot and API Settings"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Game-Specific Settings */}
              <div className="flex items-center gap-3 flex-wrap pt-2 lg:pt-0 border-t lg:border-t-0 border-dashed border-current/25">
                {gameId === 'spectrum' && (
                  <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold cursor-pointer select-none">
                    <EyeOff className="w-3.5 h-3.5 opacity-70" />
                    <span>Blind Guessing</span>
                    <input
                      type="checkbox"
                      checked={roomSettings.blindGuessing}
                      onChange={(e) => onUpdateSettings({ blindGuessing: e.target.checked })}
                      className="w-4 h-4 accent-[#c96a42] rounded cursor-pointer"
                    />
                  </label>
                )}

                {gameId === 'cipher' && (
                  <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold">
                    <span>Guessing:</span>
                    <select
                      value={roomSettings.cipherConsensusMode || 'rotating'}
                      onChange={(e) =>
                        onUpdateSettings({ cipherConsensusMode: e.target.value as 'rotating' | 'voting' })
                      }
                      className="input-print px-2 py-1 text-xs font-bold text-[#1f2022]"
                    >
                      <option value="rotating">Rotating Guesser + Team Chat</option>
                      <option value="voting">Majority Vote + Team Chat</option>
                    </select>
                  </label>
                )}

                {gameId === 'sketch' && (
                  <div className="flex flex-col gap-2 w-full lg:w-auto">
                    <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold">
                      <span>Mode:</span>
                      <select
                        value={roomSettings.sketchMode || 'pass_and_bluff'}
                        onChange={(e) =>
                          onUpdateSettings({ sketchMode: e.target.value as SketchMode })
                        }
                        className="input-print px-2 py-1 text-xs font-bold text-[#1f2022]"
                      >
                        <option value="pass_and_bluff">Pass the Picture + Doodle-Lie</option>
                        <option value="pass_the_picture">Pass the Picture (Classic)</option>
                        <option value="doodle_lie">Doodle-Lie (Quick Play)</option>
                      </select>
                    </label>
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="font-mono text-[10px] uppercase font-bold opacity-70 mr-1">
                        Decks:
                      </span>
                      {SKETCH_DECK_OPTIONS.map((deck) => {
                        const activeDecks: SketchPromptCategory[] =
                          roomSettings.sketchDecks && roomSettings.sketchDecks.length > 0
                            ? roomSettings.sketchDecks
                            : SKETCH_DECK_OPTIONS.map((d) => d.id);
                        const isSelected = activeDecks.includes(deck.id);
                        return (
                          <button
                            key={deck.id}
                            type="button"
                            onClick={() => {
                              const next = isSelected
                                ? activeDecks.filter((id) => id !== deck.id)
                                : [...activeDecks, deck.id];
                              if (next.length === 0) return; // Keep at least 1 deck active
                              onUpdateSettings({
                                sketchDecks:
                                  next.length === SKETCH_DECK_OPTIONS.length ? undefined : next
                              });
                            }}
                            className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold uppercase transition ${
                              isSelected
                                ? 'bg-[#2b5b6c] text-[#faf6ec] border-[#1f2022]'
                                : 'bg-[#ede5d4] text-[#5b564b] border-[#b8ae99] opacity-70 hover:opacity-100'
                            }`}
                            title={isSelected ? `Exclude ${deck.label} prompts` : `Include ${deck.label} prompts`}
                          >
                            {deck.label}
                          </button>
                        );
                      })}
                    </div>
                    <label className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={!!roomSettings.collectTraces}
                        onChange={(e) => onUpdateSettings({ collectTraces: e.target.checked })}
                        className="w-3.5 h-3.5 accent-[#2b5b6c] cursor-pointer"
                      />
                      <span>Save anonymized drawings (Room — remembered)</span>
                    </label>
                  </div>
                )}

                {gameId === 'bidding_war' && (
                  <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold cursor-pointer select-none">
                    <span>Animate War Card Flips</span>
                    <input
                      type="checkbox"
                      checked={roomSettings.biddingWarAnimateFlips !== false}
                      onChange={(e) => onUpdateSettings({ biddingWarAnimateFlips: e.target.checked })}
                      className="w-4 h-4 accent-[#d4b26a] rounded cursor-pointer"
                    />
                  </label>
                )}

                {gameId === 'cancel_out' && (
                  <>
                    <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold">
                      <span>Deck:</span>
                      <select
                        value={roomSettings.cancelOutDeck || 'easy'}
                        onChange={(e) =>
                          onUpdateSettings({ cancelOutDeck: e.target.value as 'easy' | 'standard' })
                        }
                        className="input-print px-2 py-1 text-xs font-bold text-[#1f2022]"
                      >
                        <option value="easy">Everyday (Easy)</option>
                        <option value="standard">Standard (Abstract)</option>
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-2 font-mono text-xs font-semibold">
                      <span>Rounds:</span>
                      <select
                        value={roomSettings.cancelOutRounds || 0}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          onUpdateSettings({ cancelOutRounds: val === 0 ? undefined : val });
                        }}
                        className="input-print px-2 py-1 text-xs font-bold text-[#1f2022]"
                      >
                        <option value={0}>Auto (2 per player)</option>
                        <option value={6}>6 Rounds</option>
                        <option value={8}>8 Rounds</option>
                        <option value={12}>12 Rounds</option>
                      </select>
                    </label>
                  </>
                )}

                {gameId === 'poison_pill' && (
                  <span className={`font-mono text-[11px] font-semibold ${theme.mutedText}`}>
                    First to 2 rounds won (or last standing)
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Local AI download status indicator (ONLY for LLM games that actually use bge-small!) */}
          {canControlLobby &&
            !isStrategyGame &&
            localBotState.status !== 'idle' &&
            players.some((p) => p.botType === 'local') && (
              <div
                className={`px-3 py-1.5 rounded border font-mono text-[11px] flex items-center justify-between gap-2 ${
                  localBotState.status === 'ready'
                    ? 'bg-[#e8f2ee] border-[#3f7e7d] text-[#1f4d43]'
                    : localBotState.status === 'error'
                    ? 'bg-[#fceae7] border-[#c83e2b] text-[#8d2416]'
                    : 'bg-[#fff9ec] border-[#d9a441] text-[#6d4f12]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {localBotState.status === 'loading' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cpu className="w-3.5 h-3.5" />
                  )}
                  <span>{localBotState.message}</span>
                </span>
                {localBotState.status === 'loading' && (
                  <span className="font-bold">{localBotState.progress}%</span>
                )}
              </div>
            )}

          {/* Transparent notice when room-level anonymized drawing capture is active */}
          {gameId === 'sketch' && roomSettings.collectTraces && (
            <div className="px-3 py-2 rounded border-2 border-[#2b5b6c] bg-[#e5f0f2] text-[#1f3b45] font-mono text-[11px] flex items-center justify-between gap-2 flex-wrap">
              <span>
                <strong>Dataset Notice:</strong> This room is saving anonymized drawings &amp; guesses for offline export (zero names/IDs).
              </span>
              {localPlayer && localPlayer.role === 'player' && (
                <button
                  type="button"
                  onClick={() => onUpdateLocalPlayer({ traceOptOut: !localPlayer.traceOptOut })}
                  className={`px-2.5 py-0.5 rounded border border-[#1f2022] font-bold text-[10px] uppercase ${
                    localPlayer.traceOptOut
                      ? 'bg-[#2e6f56] text-[#faf6ec]'
                      : 'bg-[#faf6ec] text-[#8d2416]'
                  }`}
                >
                  {localPlayer.traceOptOut ? 'Opted Out (Re-enable)' : 'Opt Out'}
                </button>
              )}
            </div>
          )}

          {/* Player & Bot Roster (Spectator Displays are NOT players and are excluded) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {rosterPlayers.map((p) => {
              const isMe = p.id === localPlayer?.id;
              const isOffline = !p.isBot && !p.connected;
              return (
                <div
                  key={p.id}
                  className={`p-2.5 rounded-md border-2 flex items-center justify-between gap-2 ${
                    isOffline
                      ? 'bg-[#ede5d4]/80 text-[#5b564b] border-dashed border-[#9b927f] opacity-80'
                      : isMe
                      ? 'bg-[#fff9ec] text-[#1f2022] border-[#1f2022] shadow-[2px_2px_0_#d9a441]'
                      : p.isBot
                      ? 'bg-[#faf6ec] text-[#1f2022] border-dashed border-[#6e6759]'
                      : 'bg-[#faf6ec]/95 text-[#1f2022] border-[#b8ae99]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      disabled={!(canControlLobby && p.isBot)}
                      onClick={() => canControlLobby && p.isBot && setEditingBot(p)}
                      className={`w-10 h-10 rounded-full border-2 border-[#1f2022] flex items-center justify-center text-lg shrink-0 shadow-[1.5px_1.5px_0_rgba(0,0,0,0.2)] transition ${
                        canControlLobby && p.isBot ? 'hover:scale-105 cursor-pointer' : 'cursor-default'
                      }`}
                      style={{ backgroundColor: `${p.color}42` }}
                      title={canControlLobby && p.isBot ? 'Click to edit bot icon, name & personality' : undefined}
                    >
                      {p.avatar}
                    </button>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1f2022] flex items-center gap-1.5 flex-wrap leading-tight">
                        <span className="truncate">{p.name}</span>
                        {isMe && (
                          <span className="font-mono text-[9px] uppercase text-[#2b5b6c] font-bold">
                            (You)
                          </span>
                        )}
                        {p.isBot && (
                          <span
                            className="stamp-badge text-[9px] text-white px-1.5 py-0.5"
                            style={{ backgroundColor: p.color || '#1f2022' }}
                          >
                            {getBotBadge(p)}
                          </span>
                        )}
                        {overflowIds.has(p.id) && (
                          <span className="stamp-badge text-[9px] bg-[#d9a441]/30 border border-[#1f2022] text-[#1f2022] px-1.5 py-0.5">
                            Spectating (Full)
                          </span>
                        )}
                        {p.systemPrompt && (
                          <span
                            className="stamp-badge text-[9px] bg-[#d9a441]/30 border border-[#1f2022] text-[#1f2022] px-1 py-0.5 inline-flex items-center gap-0.5 cursor-help"
                            title={`Persona: "${p.systemPrompt}"`}
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[10px] font-semibold">
                        {isOffline && (
                          <span className="stamp-badge text-[9px] bg-[#fceae7] text-[#8d2416] border border-[#c83e2b] px-1.5 py-0.5 inline-flex items-center gap-0.5">
                            <WifiOff className="w-2.5 h-2.5" />
                            Offline
                          </span>
                        )}
                        {p.isHost && (
                          <span className="inline-flex items-center gap-0.5 text-[#9c6b14]">
                            <Crown className="w-3 h-3" /> Host
                          </span>
                        )}
                        {p.role !== 'spectator_tv' && isPlayerReadyOrController(p) && (
                          <span className="stamp-badge text-[9px] bg-[#2e6f56] text-[#faf6ec] px-1.5 py-0.5 inline-flex items-center gap-0.5">
                            <Check className="w-2.5 h-2.5" strokeWidth={3} />
                            Ready
                          </span>
                        )}
                        {p.role === 'spectator_tv' ? (
                          <span className="inline-flex items-center gap-0.5 text-[#2b5b6c]">
                            <Tv className="w-3 h-3" /> Spectator Display
                          </span>
                        ) : usesTeams ? (
                          <span
                            className={`px-1.5 py-0.2 rounded border text-[9px] uppercase font-bold ${
                              p.team === 'white'
                                ? 'bg-white text-[#1f2022] border-[#1f2022]'
                                : 'bg-[#1f2022] text-[#f3ede0] border-[#1f2022]'
                            }`}
                          >
                            {p.team}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isMe && p.role === 'player' && usesTeams && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextTeam: TeamId = p.team === 'white' ? 'black' : 'white';
                          onUpdateLocalPlayer({ team: nextTeam });
                        }}
                        className="font-mono text-[10px] font-bold px-2 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#faf6ec] hover:bg-[#e3d8c1] inline-flex items-center gap-1 transition"
                        title="Switch team"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>Team</span>
                      </button>
                    )}

                    {canControlLobby && p.isBot && (
                      <>
                        {isStrategyGame && (
                          <button
                            type="button"
                            onClick={() =>
                              onSetBotPersonality(
                                p.id,
                                cycleStrategyPersonality(p.botPersonality as StrategyBotPersonality)
                              )
                            }
                            className="font-mono text-[9px] font-bold uppercase px-1.5 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#ede5d4] hover:bg-[#d9a441] transition"
                            title="Cycle strategy personality"
                          >
                            Cycle
                          </button>
                        )}
                        {usesTeams && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextTeam: TeamId = p.team === 'white' ? 'black' : 'white';
                              onSetPlayerTeam(p.id, nextTeam);
                            }}
                            className="font-mono text-[10px] font-bold px-1.5 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#faf6ec] hover:bg-[#e3d8c1] transition"
                            title={`Move ${p.name} to ${p.team === 'white' ? 'Black' : 'White'} Team`}
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingBot(p)}
                          className="p-1 rounded border-[1.5px] border-[#b8ae99] hover:border-[#1f2022] text-[#1f2022] hover:bg-[#e3d8c1] transition"
                          title="Edit bot icon, name & personality"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBot(p.id)}
                          className="p-1 rounded border-[1.5px] border-transparent hover:border-[#c83e2b] text-[#c83e2b] hover:bg-[#fceae7] transition"
                          title="Remove bot"
                          aria-label={`Remove ${p.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    {isHost && !isMe && !p.isBot && p.connected && p.role === 'player' && (
                      <button
                        type="button"
                        onClick={() => onPassHostTo(p.id)}
                        className="font-mono text-[10px] font-bold px-1.5 py-1 rounded border-[1.5px] border-[#1f2022] bg-[#faf6ec] hover:bg-[#d9a441] inline-flex items-center gap-1 transition"
                        title={`Pass host role to ${p.name}`}
                      >
                        <Crown className="w-3 h-3" />
                      </button>
                    )}

                    {canControlLobby && !isMe && !p.isBot && !p.isHost && (
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.id)}
                        className="p-1 rounded border-[1.5px] border-transparent hover:border-[#c83e2b] text-[#c83e2b] hover:bg-[#fceae7] transition"
                        title={`Remove ${p.name} from room`}
                        aria-label={`Kick ${p.name}`}
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {players.filter((p) => p.role !== 'spectator_tv' || p.isBot).length === 0 && (
              <div className="col-span-full font-mono text-xs uppercase tracking-widest opacity-75 border border-dashed border-current/40 px-4 py-4 rounded text-center">
                Add bots above or scan the QR code to join
              </div>
            )}
          </div>

          {/* Launch Bar */}
          <div className="flex items-center justify-between gap-4 pt-3 border-t border-dashed border-current/30 flex-wrap">
            <div className="font-mono text-[11px] flex items-center gap-2 flex-wrap">
              <span className="stamp-badge text-[10px] bg-[#ede5d4] border border-[#1f2022] px-2 py-0.5 text-[#1f2022]">
                {readyCount}/{Math.max(playablePlayers.length, meta.minPlayers)} Ready
              </span>
              {overflowSpectators.length > 0 && (
                <span className="stamp-badge text-[10px] bg-[#d9a441]/30 border border-current px-2 py-0.5">
                  {overflowSpectators.length} Spectating
                </span>
              )}
              {launchIssue && (
                <span
                  className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${
                    launchIssue.blocking
                      ? 'bg-[#fceae7] text-[#8d2416] border-[#c83e2b]'
                      : 'bg-[#fff3cd] text-[#6b4e00] border-[#d9a441]'
                  }`}
                >
                  {launchIssue.message}
                </span>
              )}
            </div>

            {canControlLobby ? (
              <button
                type="button"
                onClick={onStartGame}
                disabled={!allReady || launchBlocked}
                title={
                  launchBlocked
                    ? launchIssue?.message
                    : !allReady
                    ? 'Waiting for all seated players to Ready Up'
                    : undefined
                }
                className={`btn-stamp px-7 py-2.5 text-lg inline-flex items-center gap-2 disabled:opacity-45 ${theme.accentBg} ${theme.accentText}`}
              >
                <Play className="w-4 h-4" />
                <span>Start {meta.name}</span>
              </button>
            ) : (
              <span className="font-mono text-xs bg-[#ede5d4] text-[#5b564b] border border-dashed border-[#7d7564] px-3 py-2 rounded">
                {allReady ? 'Waiting for host to launch...' : 'Tap Ready Up to start'}
              </span>
            )}
          </div>
        </div>
      </section>

      <EditBotModal
        bot={editingBot}
        isStrategyGame={isStrategyGame}
        usesTeams={usesTeams}
        onClose={() => setEditingBot(null)}
        onSave={onUpdateBot}
      />
    </>
  );
};
