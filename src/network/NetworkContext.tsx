import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { BotType, Player, PlayerProfile, RoomSettings, NetworkEnvelope, TeamId, StrategyBotPersonality } from '../types/network';
import {
  GAME_META,
  SavedBotTemplate,
  getStrategyPersonalityMeta,
  loadSavedBotProfiles,
  loadSavedStrategyBots,
  partitionPlayersForGame,
  saveBotProfileOverride,
  saveStrategyBotsForGame
} from '../config/games';
import { SpectrumGameState, SpectrumAction } from '../types/spectrum';
import { CipherGameState, CipherAction, CipherChatKind, CipherChatMessage, RoundTurn } from '../types/cipher';
import {
  buildChatMessage,
  CIPHER_CHAT_MAX_PER_THREAD,
  getAllowedChatRecipients,
  makeChatThreadKey
} from '../games/cipher/cipherChat';
import { SketchGameState, SketchAction } from '../types/sketch';
import { BiddingWarAction, BiddingWarGameState } from '../types/biddingWar';
import { CancelOutAction, CancelOutGameState } from '../types/cancelOut';
import { PoisonPillAction, PoisonPillGameState } from '../types/poisonPill';
import { initBiddingWarState, pickBiddingWarBotAction, reduceBiddingWarAction } from '../games/biddingWar/biddingWarLogic';
import {
  getCancelOutDeckWords,
  initCancelOutState,
  pickChaosCancelOutHint,
  reduceCancelOutAction
} from '../games/cancelOut/cancelOutLogic';
import { initPoisonPillState, pickPoisonPillBotAction, reducePoisonPillAction } from '../games/poisonPill/poisonPillLogic';
import { ConnectionStatus, peerService } from './peerService';
import {
  evaluateRoundScores,
  generateRandomTarget,
  initSpectrumGameState
} from '../games/spectrum/spectrumLogic';
import { getRandomCard } from '../games/spectrum/spectrumDecks';
import {
  getEligibleVoters,
  initCipherGameState,
  reduceCipherAction
} from '../games/cipher/cipherLogic';
import { generateRandomCipherCode } from '../games/cipher/cipherWordList';
import {
  applySketchAction,
  getAssignedChain,
  getCurrentStepKind,
  getExpectedBluffers,
  getExpectedVoters,
  getLastDrawingEntry,
  getLastEntry,
  initSketchGameState
} from '../games/sketch/sketchLogic';
import {
  collectConsentedChainTraces,
  getRoomCollectTraces,
  saveLocalTrace,
  setRoomCollectTraces
} from '../games/sketch/traceExport';
import { DEFAULT_GEMINI_MODEL, botService } from '../services/botService';
import { ThinkingPreference } from '../services/geminiPresets';
import { localBotService } from '../services/localBotService';
import { sketchBotService } from '../services/sketchBotService';
import { APP_PROTOCOL } from '../config/brand';
import { recordDebugLog } from '../utils/debugLog';
import {
  downgradeOrphanedBots,
  getCanControlLobby,
  pickNextHostId,
  shouldChaosBotActNow
} from './handoffLogic';
import {
  AllGameStates,
  getOrCreateClientId,
  remapPlayerIdInAllGames,
  upsertResumedPlayer
} from './reconnectLogic';

interface NetworkContextValue {
  status: ConnectionStatus;
  statusMessage: string;
  roomCode: string;
  isHost: boolean;
  canControlLobby: boolean;
  localPlayer: Player | null;
  players: Player[];
  roomSettings: RoomSettings;
  spectrumState: SpectrumGameState | null;
  cipherState: CipherGameState | null;
  cipherChatMessages: Record<string, CipherChatMessage[]>;
  cipherChatAsking: Record<string, boolean>;
  sendCipherChat: (team: TeamId, kind: CipherChatKind, text: string) => void;
  askCipherBots: (team: TeamId, kind: CipherChatKind) => void;
  sketchState: SketchGameState | null;
  biddingWarState: BiddingWarGameState | null;
  cancelOutState: CancelOutGameState | null;
  poisonPillState: PoisonPillGameState | null;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  geminiModel: string;
  setGeminiModel: (model: string) => void;
  geminiCreativeModel: string;
  setGeminiCreativeModel: (model: string) => void;
  geminiThinkingLevel: ThinkingPreference;
  setGeminiThinkingLevel: (level: ThinkingPreference) => void;
  addBot: (
    type: BotType,
    team?: TeamId,
    model?: string,
    systemPrompt?: string,
    name?: string,
    creativeModel?: string,
    thinkingLevel?: ThinkingPreference,
    botPersonality?: StrategyBotPersonality
  ) => void;
  removeBot: (botId: string) => void;
  updateBot: (
    botId: string,
    patch: Partial<Pick<Player, 'name' | 'avatar' | 'color' | 'botPersonality' | 'team'>>
  ) => void;
  restoreSavedStrategyBots: (gameId?: RoomSettings['gameId']) => void;
  setPlayerTeam: (playerId: string, team: TeamId) => void;
  setBotPersonality: (playerId: string, personality: StrategyBotPersonality) => void;
  passHostTo: (targetPlayerId: string) => void;
  kickPlayer: (targetPlayerId: string) => void;
  retryReconnect: () => void;
  createRoom: (code: string, profile: PlayerProfile, settings?: Partial<RoomSettings>) => Promise<string>;
  joinRoom: (code: string, profile: PlayerProfile) => Promise<void>;
  disconnect: () => void;
  updateSettings: (newSettings: Partial<RoomSettings>) => void;
  updateLocalPlayer: (data: Partial<Player>) => void;
  startActiveGame: () => void;
  returnToLobby: () => void;
  dispatchSpectrumAction: (action: SpectrumAction) => void;
  dispatchCipherAction: (action: CipherAction) => void;
  dispatchSketchAction: (action: SketchAction) => void;
  dispatchBiddingWarAction: (action: BiddingWarAction) => void;
  dispatchCancelOutAction: (action: CancelOutAction) => void;
  dispatchPoisonPillAction: (action: PoisonPillAction) => void;
}

const NetworkContext = createContext<NetworkContextValue | null>(null);

export const NetworkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [roomCode, setRoomCode] = useState<string>('');
  const [isHost, setIsHost] = useState<boolean>(false);
  const [localPlayer, setLocalPlayer] = useState<Player | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [roomSettings, setRoomSettings] = useState<RoomSettings>({
    gameId: 'spectrum',
    blindGuessing: true,
    roundTimerSeconds: 0,
    pointsToWin: 10,
    sketchMode: 'pass_and_bluff',
    cipherConsensusMode: 'rotating',
    collectTraces: getRoomCollectTraces()
  });

  const [cipherChatMessages, setCipherChatMessages] = useState<Record<string, CipherChatMessage[]>>({});
  const [cipherChatAsking, setCipherChatAsking] = useState<Record<string, boolean>>({});
  const cipherChatStoreRef = useRef<Record<string, CipherChatMessage[]>>({});
  const cipherChatLastSentRef = useRef<Record<string, number>>({});
  const cipherChatRevealedRef = useRef<boolean>(false);

  const [geminiApiKey, setGeminiApiKeyState] = useState<string>(() => {
    return localStorage.getItem(APP_PROTOCOL.storageKeys.geminiApiKey) || '';
  });

  const setGeminiApiKey = (key: string) => {
    const trimmed = key.trim();
    setGeminiApiKeyState(trimmed);
    if (trimmed) {
      localStorage.setItem(APP_PROTOCOL.storageKeys.geminiApiKey, trimmed);
    } else {
      localStorage.removeItem(APP_PROTOCOL.storageKeys.geminiApiKey);
    }
  };

  const [geminiModel, setGeminiModelState] = useState<string>(() => {
    const saved = localStorage.getItem(APP_PROTOCOL.storageKeys.geminiModel);
    if (!saved || saved === 'gemini-3-flash-preview') return DEFAULT_GEMINI_MODEL;
    return saved;
  });

  const setGeminiModel = (model: string) => {
    setGeminiModelState(model);
    localStorage.setItem(APP_PROTOCOL.storageKeys.geminiModel, model);
  };

  const [geminiCreativeModel, setGeminiCreativeModelState] = useState<string>(() => {
    return localStorage.getItem(APP_PROTOCOL.storageKeys.geminiCreativeModel) || '';
  });

  const setGeminiCreativeModel = (model: string) => {
    setGeminiCreativeModelState(model);
    localStorage.setItem(APP_PROTOCOL.storageKeys.geminiCreativeModel, model);
  };

  const [geminiThinkingLevel, setGeminiThinkingLevelState] = useState<ThinkingPreference>(() => {
    const saved = localStorage.getItem(APP_PROTOCOL.storageKeys.geminiThinkingLevel) as ThinkingPreference | null;
    return saved || 'auto';
  });

  const setGeminiThinkingLevel = (level: ThinkingPreference) => {
    setGeminiThinkingLevelState(level);
    localStorage.setItem(APP_PROTOCOL.storageKeys.geminiThinkingLevel, level);
  };

  const [spectrumState, setSpectrumState] = useState<SpectrumGameState | null>(null);
  const [cipherState, setCipherState] = useState<CipherGameState | null>(null);
  const [sketchState, setSketchState] = useState<SketchGameState | null>(null);
  const [biddingWarState, setBiddingWarState] = useState<BiddingWarGameState | null>(null);
  const [cancelOutState, setCancelOutState] = useState<CancelOutGameState | null>(null);
  const [poisonPillState, setPoisonPillState] = useState<PoisonPillGameState | null>(null);

  const handoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectInFlightRef = useRef<boolean>(false);
  const botDowngradeTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const intentionalDisconnectRef = useRef<boolean>(false);
  const roomCodeRef = useRef<string>('');
  const localPlayerRef = useRef<Player | null>(null);

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const cancelBotDowngradeTimer = (playerId?: string) => {
    if (!playerId) return;
    const t = botDowngradeTimersRef.current.get(playerId);
    if (t) {
      clearTimeout(t);
      botDowngradeTimersRef.current.delete(playerId);
    }
  };

  const clearAllBotDowngradeTimers = () => {
    botDowngradeTimersRef.current.forEach((t) => clearTimeout(t));
    botDowngradeTimersRef.current.clear();
  };

  const buildReconnectProfile = (me: Player): PlayerProfile => ({
    clientId: me.clientId || getOrCreateClientId(),
    name: me.name,
    avatar: me.avatar,
    color: me.color,
    role: me.role,
    team: me.team,
    ready: me.ready,
    traceConsent: me.traceConsent,
    traceOptOut: me.traceOptOut
  });

  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  useEffect(() => {
    localPlayerRef.current = localPlayer;
  }, [localPlayer]);

  // Explicit pagehide signal for instant host handoff when closing a tab or navigating away
  useEffect(() => {
    const handlePageHide = () => {
      if (peerService.getIsHost()) {
        broadcastHandoffIfHost(undefined, false);
        peerService.disconnect();
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, []);

  // Auto-recover when returning from background app-switch or network blip (mobile / DuckDuckGo)
  useEffect(() => {
    const handleForeground = () => {
      if (document.visibilityState === 'hidden') return;
      peerService.ensureSignalingConnected();
      if (!roomCodeRef.current || intentionalDisconnectRef.current) return;

      if (peerService.getIsHost()) {
        hostBroadcastRoomUpdate(
          hostStateRef.current.players,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch,
          hostStateRef.current.biddingWar,
          hostStateRef.current.cancelOut,
          hostStateRef.current.poisonPill
        );
      } else if (!peerService.isConnectionAlive()) {
        reconnectAttemptRef.current = 0;
        clearReconnectTimer();
        void attemptClientRejoin('Reconnecting after returning to app...', true);
      }
    };

    document.addEventListener('visibilitychange', handleForeground);
    window.addEventListener('online', handleForeground);
    return () => {
      document.removeEventListener('visibilitychange', handleForeground);
      window.removeEventListener('online', handleForeground);
    };
  }, []);

  // Keep references for Host state processing
  const hostStateRef = useRef({
    players: [] as Player[],
    settings: roomSettings,
    spectrum: null as SpectrumGameState | null,
    cipher: null as CipherGameState | null,
    sketch: null as SketchGameState | null,
    biddingWar: null as BiddingWarGameState | null,
    cancelOut: null as CancelOutGameState | null,
    poisonPill: null as PoisonPillGameState | null,
    apiKey: geminiApiKey,
    model: geminiModel,
    creativeModel: geminiCreativeModel,
    thinkingLevel: geminiThinkingLevel
  });

  useEffect(() => {
    hostStateRef.current = {
      players,
      settings: roomSettings,
      spectrum: spectrumState,
      cipher: cipherState,
      sketch: sketchState,
      biddingWar: biddingWarState,
      cancelOut: cancelOutState,
      poisonPill: poisonPillState,
      apiKey: geminiApiKey,
      model: geminiModel,
      creativeModel: geminiCreativeModel,
      thinkingLevel: geminiThinkingLevel
    };
  }, [
    players,
    roomSettings,
    spectrumState,
    cipherState,
    sketchState,
    biddingWarState,
    cancelOutState,
    poisonPillState,
    geminiApiKey,
    geminiModel,
    geminiCreativeModel,
    geminiThinkingLevel
  ]);

  // Listen to peer connection status
  useEffect(() => {
    const unsubStatus = peerService.onStatus((s, msg) => {
      setStatus(s);
      if (msg) setStatusMessage(msg);
    });

    const unsubMsg = peerService.onMessage((envelope: NetworkEnvelope) => {
      handleIncomingEnvelope(envelope);
    });

    return () => {
      unsubStatus();
      unsubMsg();
    };
  }, [isHost]);

  // Host broadcast helper (also syncs hostStateRef immediately so rapid/batch actions never see stale state)
  const hostBroadcastRoomUpdate = useCallback((
    updatedPlayers: Player[],
    updatedSettings: RoomSettings,
    specState: SpectrumGameState | null,
    ciphState: CipherGameState | null,
    skState: SketchGameState | null = null,
    bwState: BiddingWarGameState | null = hostStateRef.current.biddingWar,
    coState: CancelOutGameState | null = hostStateRef.current.cancelOut,
    ppState: PoisonPillGameState | null = hostStateRef.current.poisonPill
  ) => {
    hostStateRef.current.players = updatedPlayers;
    hostStateRef.current.settings = updatedSettings;
    hostStateRef.current.spectrum = specState;
    hostStateRef.current.cipher = ciphState;
    hostStateRef.current.sketch = skState;
    hostStateRef.current.biddingWar = bwState;
    hostStateRef.current.cancelOut = coState;
    hostStateRef.current.poisonPill = ppState;

    peerService.broadcast({
      type: 'ROOM_UPDATE',
      senderId: peerService.getLocalPlayerId(),
      timestamp: Date.now(),
      payload: {
        players: updatedPlayers,
        settings: updatedSettings,
        spectrumState: specState,
        cipherState: ciphState,
        sketchState: skState,
        biddingWarState: bwState,
        cancelOutState: coState,
        poisonPillState: ppState
      }
    });
  }, []);

  // Bot Turn Coordinator & 30s REVEAL auto-advance on Host
  useEffect(() => {
    if (!isHost || !spectrumState) return;
    const currentRound = spectrumState.roundNumber;

    // 1. Bot as Clue-Giver
    if (spectrumState.phase === 'WAITING_FOR_CLUE' && spectrumState.currentCard) {
      const activeGiver = players.find(p => p.id === spectrumState.currentClueGiverId);
      if (activeGiver?.isBot) {
        const timer = setTimeout(async () => {
          const pre = hostStateRef.current.spectrum;
          if (!pre || pre.phase !== 'WAITING_FOR_CLUE' || pre.roundNumber !== currentRound) return;

          const botModel =
            activeGiver.botCreativeModel ||
            hostStateRef.current.creativeModel ||
            activeGiver.botModel ||
            hostStateRef.current.model ||
            DEFAULT_GEMINI_MODEL;
          const thinking = activeGiver.botThinkingLevel || hostStateRef.current.thinkingLevel;
          const clueResult = await botService.generateSpectrumClue(
            activeGiver.botType || 'chaos',
            { left: pre.currentCard!.left, right: pre.currentCard!.right },
            pre.secretTarget,
            hostStateRef.current.apiKey,
            botModel,
            activeGiver.systemPrompt,
            thinking
          );

          const post = hostStateRef.current.spectrum;
          if (!post || post.phase !== 'WAITING_FOR_CLUE' || post.roundNumber !== currentRound) return;

          dispatchSpectrumAction({
            type: 'SUBMIT_CLUE',
            clue: clueResult.clue,
            reasoning: clueResult.reasoning
          });
        }, 1800);

        return () => clearTimeout(timer);
      }
    }

    // 2. Bots as Guessers (properly cancel all timers on cleanup + guard against stale rounds)
    // Chaos bots act as last-minute fill: wait until all connected humans have locked in.
    if (spectrumState.phase === 'GUESSING' && spectrumState.currentCard && spectrumState.clue) {
      const pendingConnectedHumans = players
        .filter(
          (p) =>
            !p.isBot &&
            p.role === 'player' &&
            p.connected &&
            p.id !== spectrumState.currentClueGiverId &&
            !spectrumState.guesses[p.id]?.lockedIn
        )
        .map((p) => p.id);

      const botGuessers = players.filter(
        (p) =>
          p.isBot &&
          p.id !== spectrumState.currentClueGiverId &&
          !spectrumState.guesses[p.id]?.lockedIn &&
          shouldChaosBotActNow(p, pendingConnectedHumans)
      );

      const timers: ReturnType<typeof setTimeout>[] = [];
      botGuessers.forEach((bot, index) => {
        const delayMs = (bot.botType || 'chaos') === 'chaos' ? 600 + index * 250 : 1500 + index * 600;
        const timer = setTimeout(async () => {
          const pre = hostStateRef.current.spectrum;
          if (
            !pre ||
            pre.phase !== 'GUESSING' ||
            pre.roundNumber !== currentRound ||
            pre.guesses[bot.id]?.lockedIn
          ) {
            return;
          }

          const botModel = bot.botModel || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
          const thinking = bot.botThinkingLevel || hostStateRef.current.thinkingLevel;
          const guessResult = await botService.generateSpectrumGuess(
            bot.botType || 'chaos',
            { left: pre.currentCard!.left, right: pre.currentCard!.right },
            pre.clue,
            hostStateRef.current.apiKey,
            botModel,
            bot.systemPrompt,
            thinking
          );

          const post = hostStateRef.current.spectrum;
          if (
            !post ||
            post.phase !== 'GUESSING' ||
            post.roundNumber !== currentRound ||
            post.guesses[bot.id]?.lockedIn
          ) {
            return;
          }

          dispatchSpectrumAction({
            type: 'LOCK_IN_GUESS',
            playerId: bot.id,
            guess: guessResult.guess,
            reasoning: guessResult.reasoning
          });
        }, delayMs);

        timers.push(timer);
      });

      return () => timers.forEach(clearTimeout);
    }

    // 3. Auto-advance REVEAL after 30s so Spectrum never hangs (e.g. TV-hosted or all-bot matches)
    if (spectrumState.phase === 'REVEAL') {
      const timer = setTimeout(() => {
        const cur = hostStateRef.current.spectrum;
        if (cur && cur.phase === 'REVEAL' && cur.roundNumber === currentRound) {
          dispatchSpectrumAction({ type: 'NEXT_ROUND' });
        }
      }, 30000);
      return () => clearTimeout(timer);
    }
  }, [
    isHost,
    spectrumState?.phase,
    spectrumState?.roundNumber,
    spectrumState?.currentClueGiverId,
    spectrumState?.clue,
    Object.values(spectrumState?.guesses || {}).filter((g) => g.lockedIn).length,
    players.map((p) => `${p.id}:${p.connected}:${p.isBot}`).join(',')
  ]);

  const cipherInFlightRef = useRef<Set<string>>(new Set());

  // Cipher Bot Coordinator on Host
  useEffect(() => {
    if (!isHost || !cipherState) return;

    const { phase, roundNumber, activeTeamTurn, parallelTurns, currentTurn } = cipherState;
    const currentRound = roundNumber;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const withBotTimeout = async <T,>(promise: Promise<T>, fallback: T, ms = 12000): Promise<T> => {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          promise,
          new Promise<T>((resolve) => {
            timeoutId = setTimeout(() => resolve(fallback), ms);
          })
        ]);
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    };

    const scheduleBotEncrypt = (turn: RoundTurn, delayMs: number) => {
      if (turn.cluesSubmitted || turn.clues.every(c => c && c.trim())) return;
      const encryptor = hostStateRef.current.players.find(p => p.id === turn.encryptorId);
      if (!encryptor?.isBot) return;
      const targetTeam = turn.team;
      const key = `${currentRound}:${targetTeam}:encrypt`;
      if (cipherInFlightRef.current.has(key)) return;
      cipherInFlightRef.current.add(key);

      timers.push(setTimeout(async () => {
        try {
          const preCheck = hostStateRef.current.cipher;
          if (!preCheck || preCheck.phase === 'GAME_OVER' || preCheck.phase === 'ROUND_REVEAL' || preCheck.roundNumber !== currentRound) {
            return;
          }
          const liveTurn = preCheck.parallelTurns ? preCheck.parallelTurns[targetTeam] : preCheck.currentTurn;
          if (!liveTurn || liveTurn.cluesSubmitted || liveTurn.clues.every(c => c && c.trim())) return;

          const botModel =
            encryptor.botCreativeModel ||
            hostStateRef.current.creativeModel ||
            encryptor.botModel ||
            hostStateRef.current.model ||
            DEFAULT_GEMINI_MODEL;
          const thinking = encryptor.botThinkingLevel || hostStateRef.current.thinkingLevel;
          const teamState = targetTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
          const usedClues = Object.values(teamState.clueHistory).flat();
          const fallbackClues = await botService.generateCipherClues('chaos', liveTurn.secretCode, teamState.keywords);
          let result = fallbackClues;
          try {
            const candidate = await withBotTimeout(
              botService.generateCipherClues(
                encryptor.botType || 'chaos',
                liveTurn.secretCode,
                teamState.keywords,
                hostStateRef.current.apiKey,
                botModel,
                encryptor.systemPrompt,
                usedClues,
                thinking
              ),
              fallbackClues
            );
            if (candidate?.clues && candidate.clues.length === 3 && candidate.clues.every(c => c && c.trim())) {
              result = candidate;
            }
          } catch (err) {
            console.warn('[CipherBot] encrypt failed, using chaos fallback', err);
            recordDebugLog('cipher-bot', 'encrypt failed, chaos fallback', { team: targetTeam, err: String(err) }, 'warn');
          }

          const postCheck = hostStateRef.current.cipher;
          if (!postCheck || postCheck.phase === 'GAME_OVER' || postCheck.phase === 'ROUND_REVEAL' || postCheck.roundNumber !== currentRound) {
            return;
          }
          const postTurn = postCheck.parallelTurns ? postCheck.parallelTurns[targetTeam] : postCheck.currentTurn;
          if (!postTurn || postTurn.cluesSubmitted || postTurn.clues.every(c => c && c.trim())) return;

          dispatchCipherAction({
            type: 'SUBMIT_CLUES',
            clues: result.clues,
            team: targetTeam
          });
        } finally {
          cipherInFlightRef.current.delete(key);
        }
      }, delayMs));
    };

    const scheduleBotIntercept = (turn: RoundTurn, delayMs: number) => {
      if (currentRound <= 1) return;
      if (turn.clues.some(c => !c || !c.trim())) return;
      if (turn.interceptGuess !== undefined || turn.interceptSuccess !== undefined) return;
      const targetTeam = turn.team;
      const opposingTeam: TeamId = targetTeam === 'white' ? 'black' : 'white';
      const voters = getEligibleVoters(hostStateRef.current.players, opposingTeam, 'intercept');
      if (voters.length !== 1 || !voters[0].isBot) return;
      const leadBot = voters[0];
      const key = `${currentRound}:${targetTeam}:intercept`;
      if (cipherInFlightRef.current.has(key)) return;
      cipherInFlightRef.current.add(key);

      timers.push(setTimeout(async () => {
        try {
          const preCheck = hostStateRef.current.cipher;
          if (!preCheck || preCheck.phase === 'GAME_OVER' || preCheck.phase === 'ROUND_REVEAL' || preCheck.roundNumber !== currentRound) {
            return;
          }
          const liveTurn = preCheck.parallelTurns ? preCheck.parallelTurns[targetTeam] : preCheck.currentTurn;
          if (!liveTurn || liveTurn.interceptGuess !== undefined || liveTurn.interceptSuccess !== undefined) return;

          const voters = getEligibleVoters(hostStateRef.current.players, opposingTeam, 'intercept');
          const isVotingMode = preCheck.consensusMode === 'voting';
          if (isVotingMode && (voters.length !== 1 || !voters[0].isBot)) return;
          if (!isVotingMode && voters.length !== 1) return;
          if (!voters[0].isBot) return;
          const botModel = leadBot.botModel || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
          const thinking = leadBot.botThinkingLevel || hostStateRef.current.thinkingLevel;
          const targetTeamState = targetTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
          const oppTeamState = opposingTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
          const fallback = { guess: generateRandomCipherCode(), reasoning: 'Timeout fallback intercept.' };
          let result: { guess: [number, number, number]; reasoning?: string } = fallback;
          try {
            result = await withBotTimeout(
              botService.generateCipherInterceptGuess(
                leadBot.botType || 'chaos',
                liveTurn.clues,
                targetTeamState.clueHistory,
                hostStateRef.current.apiKey,
                botModel,
                leadBot.systemPrompt,
                thinking,
                oppTeamState.opponentNotes
              ),
              fallback
            );
          } catch (err) {
            console.warn('[CipherBot] intercept failed, using random fallback', err);
            recordDebugLog('cipher-bot', 'intercept failed, random fallback', { team: targetTeam, err: String(err) }, 'warn');
          }

          const postCheck = hostStateRef.current.cipher;
          if (!postCheck || postCheck.phase === 'GAME_OVER' || postCheck.phase === 'ROUND_REVEAL' || postCheck.roundNumber !== currentRound) {
            return;
          }
          const postTurn = postCheck.parallelTurns ? postCheck.parallelTurns[targetTeam] : postCheck.currentTurn;
          if (!postTurn || postTurn.interceptGuess !== undefined || postTurn.interceptSuccess !== undefined) return;

          dispatchCipherAction({
            type: 'SUBMIT_INTERCEPT_GUESS',
            guess: result.guess,
            team: targetTeam,
            voterId: leadBot.id
          });
        } finally {
          cipherInFlightRef.current.delete(key);
        }
      }, delayMs));
    };

    const scheduleBotDecrypt = (turn: RoundTurn, delayMs: number) => {
      if (turn.clues.some(c => !c || !c.trim())) return;
      if (turn.decryptGuess !== undefined || turn.decryptSuccess !== undefined) return;
      const targetTeam = turn.team;
      const opposingTeam: TeamId = targetTeam === 'white' ? 'black' : 'white';

      if (parallelTurns && currentRound > 1) {
        const oppTurn = parallelTurns[opposingTeam];
        if (oppTurn.interceptSuccess === undefined) return;
      }

      const voters = getEligibleVoters(hostStateRef.current.players, targetTeam, 'decrypt', turn.encryptorId);
      if (voters.length !== 1 || !voters[0].isBot) return;
      const leadBot = voters[0];
      const key = `${currentRound}:${targetTeam}:decrypt`;
      if (cipherInFlightRef.current.has(key)) return;
      cipherInFlightRef.current.add(key);

      timers.push(setTimeout(async () => {
        try {
          const preCheck = hostStateRef.current.cipher;
          if (!preCheck || preCheck.phase === 'GAME_OVER' || preCheck.phase === 'ROUND_REVEAL' || preCheck.roundNumber !== currentRound) {
            return;
          }
          const liveTurn = preCheck.parallelTurns ? preCheck.parallelTurns[targetTeam] : preCheck.currentTurn;
          if (!liveTurn || liveTurn.decryptGuess !== undefined || liveTurn.decryptSuccess !== undefined) return;

          const botModel = leadBot.botModel || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
          const thinking = leadBot.botThinkingLevel || hostStateRef.current.thinkingLevel;
          const teamState = targetTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
          const fallback = { guess: generateRandomCipherCode(), reasoning: 'Timeout fallback decrypt.' };
          let result: { guess: [number, number, number]; reasoning?: string } = fallback;
          try {
            result = await withBotTimeout(
              botService.generateCipherDecryptGuess(
                leadBot.botType || 'chaos',
                liveTurn.clues,
                teamState.keywords,
                hostStateRef.current.apiKey,
                botModel,
                leadBot.systemPrompt,
                thinking,
                teamState.clueHistory
              ),
              fallback
            );
          } catch (err) {
            console.warn('[CipherBot] decrypt failed, using random fallback', err);
            recordDebugLog('cipher-bot', 'decrypt failed, random fallback', { team: targetTeam, err: String(err) }, 'warn');
          }

          const postCheck = hostStateRef.current.cipher;
          if (!postCheck || postCheck.phase === 'GAME_OVER' || postCheck.phase === 'ROUND_REVEAL' || postCheck.roundNumber !== currentRound) {
            return;
          }
          const postTurn = postCheck.parallelTurns ? postCheck.parallelTurns[targetTeam] : postCheck.currentTurn;
          if (!postTurn || postTurn.decryptGuess !== undefined || postTurn.decryptSuccess !== undefined) return;

          dispatchCipherAction({
            type: 'SUBMIT_DECRYPT_GUESS',
            guess: result.guess,
            team: targetTeam,
            voterId: leadBot.id
          });
        } finally {
          cipherInFlightRef.current.delete(key);
        }
      }, delayMs));
    };

    if (phase === 'ROUND_REVEAL') {
      timers.push(setTimeout(() => {
        const cur = hostStateRef.current.cipher;
        if (
          cur &&
          cur.phase === 'ROUND_REVEAL' &&
          cur.roundNumber === currentRound &&
          cur.activeTeamTurn === activeTeamTurn
        ) {
          dispatchCipherAction({ type: 'NEXT_CIPHER_ROUND' });
        }
      }, 30000));
    } else if (phase !== 'GAME_OVER') {
      if (parallelTurns) {
        (['white', 'black'] as const).forEach((team, idx) => {
          const t = parallelTurns[team];
          scheduleBotEncrypt(t, 1200 + idx * 250);
          scheduleBotIntercept(t, 1400 + idx * 250);
          scheduleBotDecrypt(t, 1600 + idx * 250);
        });
      } else if (currentTurn) {
        if (phase === 'ENCRYPTING') {
          scheduleBotEncrypt(currentTurn, 1200);
        } else if (phase === 'INTERCEPTING' || phase === 'DECRYPTING') {
          scheduleBotIntercept(currentTurn, 1400);
          scheduleBotDecrypt(currentTurn, 1600);
        }
      }
    }

    return () => {
      // Only clear timers that haven't fired yet — inFlightRef protects active async calls
      timers.forEach(clearTimeout);
    };
  }, [
    isHost,
    cipherState?.roundNumber,
    cipherState?.phase,
    cipherState?.activeTeamTurn,
    cipherState?.currentTurn?.encryptorId,
    cipherState?.currentTurn?.clues?.join('|'),
    cipherState?.currentTurn?.interceptGuess?.join('-'),
    cipherState?.currentTurn?.decryptGuess?.join('-'),
    cipherState?.parallelTurns?.white?.cluesSubmitted,
    cipherState?.parallelTurns?.black?.cluesSubmitted,
    cipherState?.parallelTurns?.white?.interceptSuccess,
    cipherState?.parallelTurns?.black?.interceptSuccess,
    cipherState?.parallelTurns?.white?.decryptSuccess,
    cipherState?.parallelTurns?.black?.decryptSuccess,
    players.map(p => `${p.id}:${p.team}:${p.role}:${p.isBot}`).join(',')
  ]);

  // Sketch Bot Coordinator on Host
  useEffect(() => {
    if (!isHost || !sketchState) return;
    const { phase, roundNumber, currentStepIndex, activeChainIndex } = sketchState;

    const timers: ReturnType<typeof setTimeout>[] = [];

    if (phase === 'STEP_ACTIVE') {
      const stepKind = getCurrentStepKind(sketchState);
      const pendingConnectedHumans = players
        .filter((p) => {
          if (p.isBot || p.role !== 'player' || !p.connected) return false;
          const chain = getAssignedChain(sketchState, p.id);
          return !!chain && !sketchState.stepSubmitted[chain.id];
        })
        .map((p) => p.id);

      const botPlayers = players.filter(
        (p) => p.isBot && shouldChaosBotActNow(p, pendingConnectedHumans)
      );

      botPlayers.forEach((bot, idx) => {
        const assigned = getAssignedChain(sketchState, bot.id);
        if (!assigned || sketchState.stepSubmitted[assigned.id]) return;
        const delayMs = (bot.botType || 'chaos') === 'chaos' ? 600 + idx * 250 : 1200 + idx * 550;

        const timer = setTimeout(async () => {
          const pre = hostStateRef.current.sketch;
          if (
            !pre ||
            pre.phase !== 'STEP_ACTIVE' ||
            pre.roundNumber !== roundNumber ||
            pre.currentStepIndex !== currentStepIndex ||
            pre.stepSubmitted[assigned.id]
          ) {
            return;
          }

          const currentChain = pre.chains.find((c) => c.id === assigned.id);
          if (!currentChain) return;
          const prev = getLastEntry(currentChain);
          const botModel =
            bot.botCreativeModel ||
            hostStateRef.current.creativeModel ||
            bot.botModel ||
            hostStateRef.current.model ||
            DEFAULT_GEMINI_MODEL;
          const thinking = bot.botThinkingLevel || hostStateRef.current.thinkingLevel;

          if (stepKind === 'draw') {
            const promptText =
              prev && (prev.kind === 'prompt' || prev.kind === 'caption')
                ? prev.text
                : currentChain.originPrompt;
            const drawn = await sketchBotService.generateDrawing(
              bot.botType || 'chaos',
              promptText,
              hostStateRef.current.apiKey,
              botModel,
              bot.systemPrompt,
              thinking
            );

            const post = hostStateRef.current.sketch;
            if (
              !post ||
              post.phase !== 'STEP_ACTIVE' ||
              post.roundNumber !== roundNumber ||
              post.currentStepIndex !== currentStepIndex ||
              post.stepSubmitted[assigned.id]
            ) {
              return;
            }

            dispatchSketchAction({
              type: 'SUBMIT_DRAWING',
              chainId: assigned.id,
              playerId: bot.id,
              strokes: drawn.strokes,
              imageDataUrl: drawn.imageDataUrl
            });
          } else {
            const lastDraw = getLastDrawingEntry(currentChain);
            const caption = await sketchBotService.generateCaption(
              bot.botType || 'chaos',
              lastDraw?.strokes || [],
              lastDraw?.imageDataUrl,
              currentChain.category,
              [currentChain.originPrompt],
              'caption',
              hostStateRef.current.apiKey,
              botModel,
              bot.systemPrompt,
              thinking
            );

            const post = hostStateRef.current.sketch;
            if (
              !post ||
              post.phase !== 'STEP_ACTIVE' ||
              post.roundNumber !== roundNumber ||
              post.currentStepIndex !== currentStepIndex ||
              post.stepSubmitted[assigned.id]
            ) {
              return;
            }

            dispatchSketchAction({
              type: 'SUBMIT_CAPTION',
              chainId: assigned.id,
              playerId: bot.id,
              text: caption
            });
          }
        }, delayMs);

        timers.push(timer);
      });
    } else if (phase === 'FINALE_BLUFF') {
      const chain = sketchState.chains[activeChainIndex];
      if (!chain) return;
      const expected = getExpectedBluffers(sketchState, chain);
      const pendingConnectedHumans = players
        .filter(
          (p) =>
            !p.isBot &&
            p.role === 'player' &&
            p.connected &&
            expected.includes(p.id) &&
            chain.bluffs[p.id] === undefined
        )
        .map((p) => p.id);
      const botBluffers = players.filter(
        (p) =>
          p.isBot &&
          expected.includes(p.id) &&
          chain.bluffs[p.id] === undefined &&
          shouldChaosBotActNow(p, pendingConnectedHumans)
      );

      botBluffers.forEach((bot, idx) => {
        const delayMs = (bot.botType || 'chaos') === 'chaos' ? 600 + idx * 250 : 1200 + idx * 550;
        const timer = setTimeout(async () => {
          const pre = hostStateRef.current.sketch;
          if (
            !pre ||
            pre.phase !== 'FINALE_BLUFF' ||
            pre.roundNumber !== roundNumber ||
            pre.activeChainIndex !== activeChainIndex
          ) {
            return;
          }
          const currentChain = pre.chains[activeChainIndex];
          if (!currentChain || currentChain.bluffs[bot.id] !== undefined) return;

          const lastDraw = getLastDrawingEntry(currentChain);
          const exclude = [currentChain.originPrompt, ...Object.values(currentChain.bluffs)];
          const botModel =
            bot.botCreativeModel ||
            hostStateRef.current.creativeModel ||
            bot.botModel ||
            hostStateRef.current.model ||
            DEFAULT_GEMINI_MODEL;
          const thinking = bot.botThinkingLevel || hostStateRef.current.thinkingLevel;
          const bluff = await sketchBotService.generateCaption(
            bot.botType || 'chaos',
            lastDraw?.strokes || [],
            lastDraw?.imageDataUrl,
            currentChain.category,
            exclude,
            'bluff',
            hostStateRef.current.apiKey,
            botModel,
            bot.systemPrompt,
            thinking
          );

          const post = hostStateRef.current.sketch;
          if (
            !post ||
            post.phase !== 'FINALE_BLUFF' ||
            post.roundNumber !== roundNumber ||
            post.activeChainIndex !== activeChainIndex ||
            post.chains[activeChainIndex]?.bluffs[bot.id] !== undefined
          ) {
            return;
          }

          dispatchSketchAction({
            type: 'SUBMIT_BLUFF',
            chainId: currentChain.id,
            playerId: bot.id,
            text: bluff
          });
        }, delayMs);

        timers.push(timer);
      });
    } else if (phase === 'FINALE_VOTE') {
      const chain = sketchState.chains[activeChainIndex];
      if (!chain) return;
      const expected = getExpectedVoters(sketchState, chain);
      const pendingConnectedHumans = players
        .filter(
          (p) =>
            !p.isBot &&
            p.role === 'player' &&
            p.connected &&
            expected.includes(p.id) &&
            chain.votes[p.id] === undefined
        )
        .map((p) => p.id);
      const botVoters = players.filter(
        (p) =>
          p.isBot &&
          expected.includes(p.id) &&
          chain.votes[p.id] === undefined &&
          shouldChaosBotActNow(p, pendingConnectedHumans)
      );

      botVoters.forEach((bot, idx) => {
        const delayMs = (bot.botType || 'chaos') === 'chaos' ? 550 + idx * 250 : 1100 + idx * 450;
        const timer = setTimeout(() => {
          const pre = hostStateRef.current.sketch;
          if (
            !pre ||
            pre.phase !== 'FINALE_VOTE' ||
            pre.roundNumber !== roundNumber ||
            pre.activeChainIndex !== activeChainIndex
          ) {
            return;
          }
          const currentChain = pre.chains[activeChainIndex];
          if (!currentChain || currentChain.votes[bot.id] !== undefined) return;

          const optionId = sketchBotService.pickBotVote(currentChain.voteOptions, bot.id);
          dispatchSketchAction({
            type: 'SUBMIT_VOTE',
            chainId: currentChain.id,
            voterId: bot.id,
            optionId
          });
        }, delayMs);

        timers.push(timer);
      });
    } else if (phase === 'FINALE_REVEAL') {
      const timer = setTimeout(() => {
        const cur = hostStateRef.current.sketch;
        if (
          cur &&
          cur.phase === 'FINALE_REVEAL' &&
          cur.roundNumber === roundNumber &&
          cur.activeChainIndex === activeChainIndex
        ) {
          dispatchSketchAction({ type: 'ADVANCE_FINALE' });
        }
      }, 30000);
      timers.push(timer);
    }

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [
    isHost,
    sketchState?.roundNumber,
    sketchState?.phase,
    sketchState?.currentStepIndex,
    sketchState?.activeChainIndex,
    sketchState ? Object.keys(sketchState.stepSubmitted).length : 0,
    sketchState?.chains[sketchState.activeChainIndex]
      ? Object.keys(sketchState.chains[sketchState.activeChainIndex].bluffs).length
      : 0,
    sketchState?.chains[sketchState.activeChainIndex]
      ? Object.keys(sketchState.chains[sketchState.activeChainIndex].votes).length
      : 0,
    players.map((p) => `${p.id}:${p.connected}:${p.isBot}`).join(',')
  ]);

  const handleIncomingEnvelope = (envelope: NetworkEnvelope) => {
    const { type, payload } = envelope;

    if (type === 'CIPHER_CHAT_MESSAGE') {
      const msg = payload as CipherChatMessage;
      const key = makeChatThreadKey(msg.roundNumber, msg.team, msg.kind);
      setCipherChatMessages((prev) => {
        const existing = prev[key] || [];
        if (existing.some((m) => m.id === msg.id)) return prev;
        return {
          ...prev,
          [key]: [...existing, msg].slice(-CIPHER_CHAT_MAX_PER_THREAD)
        };
      });
      return;
    }

    if (type === 'CIPHER_CHAT_REVEAL') {
      const archive = payload as Record<string, CipherChatMessage[]>;
      setCipherChatMessages(archive || {});
      return;
    }

    if (!peerService.getIsHost() && type === 'KICK') {
      const { reason } = (payload || {}) as { reason?: string };
      intentionalDisconnectRef.current = true;
      clearReconnectTimer();
      if (handoffTimerRef.current) {
        clearTimeout(handoffTimerRef.current);
        handoffTimerRef.current = null;
      }
      peerService.disconnect();
      setRoomCode('');
      setIsHost(false);
      setLocalPlayer(null);
      setPlayers([]);
      setSpectrumState(null);
      setCipherState(null);
      setSketchState(null);
      setBiddingWarState(null);
      setCancelOutState(null);
      setPoisonPillState(null);
      setStatus('error');
      setStatusMessage(reason || 'You were removed from the room by the host.');
      setTimeout(() => {
        intentionalDisconnectRef.current = false;
      }, 300);
      return;
    }

    if (type === 'ROOM_UPDATE') {
      peerService.markRoomUpdateReceived();
      reconnectAttemptRef.current = 0;
      clearReconnectTimer();
      const data = payload as {
        players: Player[];
        settings: RoomSettings;
        spectrumState: SpectrumGameState | null;
        cipherState: CipherGameState | null;
        sketchState?: SketchGameState | null;
        biddingWarState?: BiddingWarGameState | null;
        cancelOutState?: CancelOutGameState | null;
        poisonPillState?: PoisonPillGameState | null;
      };
      hostStateRef.current.players = data.players;
      hostStateRef.current.settings = data.settings;
      hostStateRef.current.spectrum = data.spectrumState;
      hostStateRef.current.cipher = data.cipherState;
      hostStateRef.current.sketch = data.sketchState || null;
      hostStateRef.current.biddingWar = data.biddingWarState || null;
      hostStateRef.current.cancelOut = data.cancelOutState || null;
      hostStateRef.current.poisonPill = data.poisonPillState || null;
      setPlayers(data.players);
      setRoomSettings(data.settings);
      setSpectrumState(data.spectrumState);
      setCipherState(data.cipherState);
      setSketchState(data.sketchState || null);
      setBiddingWarState(data.biddingWarState || null);
      setCancelOutState(data.cancelOutState || null);
      setPoisonPillState(data.poisonPillState || null);

      const myId = peerService.getLocalPlayerId();
      if (myId) {
        const syncedMe = data.players.find((p) => p.id === myId);
        if (syncedMe) {
          setLocalPlayer(syncedMe);
        }
      }
      return;
    }

    // Client: Instant host handoff or graceful disconnect failover
    if (!peerService.getIsHost() && type === 'HOST_HANDOFF') {
      const data = payload as {
        departingHostId: string;
        nextHostId: string | null;
        voluntaryHandoff?: boolean;
        hostLeaving?: boolean;
        players: Player[];
        settings: RoomSettings;
        spectrumState: SpectrumGameState | null;
        cipherState: CipherGameState | null;
        sketchState: SketchGameState | null;
        biddingWarState?: BiddingWarGameState | null;
        cancelOutState?: CancelOutGameState | null;
        poisonPillState?: PoisonPillGameState | null;
      };
      if (handoffTimerRef.current) {
        clearTimeout(handoffTimerRef.current);
        handoffTimerRef.current = null;
      }
      clearReconnectTimer();
      executeHostFailover(
        data.departingHostId,
        data.nextHostId,
        data.players,
        data.settings,
        {
          spectrum: data.spectrumState,
          cipher: data.cipherState,
          sketch: data.sketchState,
          biddingWar: data.biddingWarState || null,
          cancelOut: data.cancelOutState || null,
          poisonPill: data.poisonPillState || null
        },
        !!data.voluntaryHandoff,
        !!data.hostLeaving
      );
      return;
    }

    if (!peerService.getIsHost() && type === 'HOST_DISCONNECTED') {
      if (intentionalDisconnectRef.current || !roomCodeRef.current) return;
      // Try reconnecting to the existing host first (prevents single-phone DuckDuckGo/app-switch
      // drops from falsely triggering host failover). If the host is genuinely unreachable,
      // attemptClientRejoin falls through to executeHostFailover.
      void attemptClientRejoin('Connection lost — reconnecting...', true);
      return;
    }

    // Host-specific message handling
    if (peerService.getIsHost()) {
      const isAuthorizedController = (senderId: string) => {
        const hostIsTv = hostStateRef.current.players.some(
          (p) => p.isHost && p.role === 'spectator_tv'
        );
        const firstController = hostStateRef.current.players.find(
          (p) => !p.isBot && p.role === 'player' && p.connected
        );
        return hostIsTv && !!firstController && senderId === firstController.id;
      };

      if (type === 'PEER_CONNECTED') {
        hostBroadcastRoomUpdate(
          hostStateRef.current.players,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch,
          hostStateRef.current.biddingWar,
          hostStateRef.current.cancelOut,
          hostStateRef.current.poisonPill
        );
      } else if (type === 'JOIN_REQUEST') {
        const { player } = payload as { player: Player };
        const currentPlayers = hostStateRef.current.players;
        const { players: updated, remappedFromId } = upsertResumedPlayer(currentPlayers, player);

        cancelBotDowngradeTimer(player.id);
        if (remappedFromId) {
          cancelBotDowngradeTimer(remappedFromId);
          peerService.evictConnection(remappedFromId, true);
        }

        let nextStates: AllGameStates = {
          spectrum: hostStateRef.current.spectrum,
          cipher: hostStateRef.current.cipher,
          sketch: hostStateRef.current.sketch,
          biddingWar: hostStateRef.current.biddingWar,
          cancelOut: hostStateRef.current.cancelOut,
          poisonPill: hostStateRef.current.poisonPill
        };

        if (remappedFromId) {
          nextStates = remapPlayerIdInAllGames(remappedFromId, player.id, nextStates);
          setSpectrumState(nextStates.spectrum);
          setCipherState(nextStates.cipher);
          setSketchState(nextStates.sketch);
          setBiddingWarState(nextStates.biddingWar);
          setCancelOutState(nextStates.cancelOut);
          setPoisonPillState(nextStates.poisonPill);
        }

        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          nextStates.spectrum,
          nextStates.cipher,
          nextStates.sketch,
          nextStates.biddingWar,
          nextStates.cancelOut,
          nextStates.poisonPill
        );
      } else if (type === 'LEAVE_ROOM') {
        const { playerId } = (payload || {}) as { playerId?: string };
        const departingId = playerId || envelope.senderId;
        if (departingId && departingId !== peerService.getLocalPlayerId()) {
          cancelBotDowngradeTimer(departingId);
          peerService.evictConnection(departingId, true);
          const remaining = hostStateRef.current.players.filter((p) => p.id !== departingId);
          const updated = downgradeOrphanedBots(remaining, departingId);
          setPlayers(updated);
          hostBroadcastRoomUpdate(
            updated,
            hostStateRef.current.settings,
            hostStateRef.current.spectrum,
            hostStateRef.current.cipher,
            hostStateRef.current.sketch,
            hostStateRef.current.biddingWar,
            hostStateRef.current.cancelOut,
            hostStateRef.current.poisonPill
          );
        }
      } else if (type === 'PLAYER_DISCONNECTED') {
        const { playerId } = payload as { playerId: string };
        const updated = hostStateRef.current.players.map((p) =>
          p.id === playerId ? { ...p, connected: false } : p
        );
        // Give disconnected bot owners a 30s grace window to resume before downgrading Gemini bots
        scheduleBotDowngrade(playerId);
        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch,
          hostStateRef.current.biddingWar,
          hostStateRef.current.cancelOut,
          hostStateRef.current.poisonPill
        );
      } else if (type === 'KICK_PLAYER' && isAuthorizedController(envelope.senderId)) {
        const { playerId } = payload as { playerId: string };
        kickPlayerOnHost(playerId);
      } else if (type === 'SPECTRUM_ACTION') {
        processSpectrumActionOnHost(payload as SpectrumAction);
      } else if (type === 'CIPHER_ACTION') {
        processCipherActionOnHost(payload as CipherAction);
      } else if (type === 'CIPHER_CHAT_SEND') {
        const req = payload as { team: TeamId; kind: CipherChatKind; text: string };
        handleCipherChatSendOnHost(envelope.senderId, req.team, req.kind, req.text);
      } else if (type === 'CIPHER_ASK_BOTS') {
        const req = payload as { team: TeamId; kind: CipherChatKind };
        handleCipherAskBotsOnHost(envelope.senderId, req.team, req.kind);
      } else if (type === 'SKETCH_ACTION') {
        processSketchActionOnHost(payload as SketchAction);
      } else if (type === 'BIDDING_WAR_ACTION') {
        processBiddingWarActionOnHost(payload as BiddingWarAction);
      } else if (type === 'CANCEL_OUT_ACTION') {
        processCancelOutActionOnHost(payload as CancelOutAction);
      } else if (type === 'POISON_PILL_ACTION') {
        processPoisonPillActionOnHost(payload as PoisonPillAction);
      } else if (type === 'ADD_BOT' && isAuthorizedController(envelope.senderId)) {
        const bot = payload as Player;
        if (bot.botType === 'local') {
          localBotService.ensureLoaded().catch(() => {});
        }
        const updated = [...hostStateRef.current.players, bot];
        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      } else if (type === 'REMOVE_BOT' && isAuthorizedController(envelope.senderId)) {
        const { botId } = payload as { botId: string };
        const updated = hostStateRef.current.players.filter((p) => p.id !== botId);
        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      } else if (type === 'SET_PLAYER_TEAM' && isAuthorizedController(envelope.senderId)) {
        const { playerId, team } = payload as { playerId: string; team: TeamId };
        const updated = hostStateRef.current.players.map((p) =>
          p.id === playerId ? { ...p, team } : p
        );
        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      } else if (type === 'SET_BOT_PERSONALITY' && isAuthorizedController(envelope.senderId)) {
        const { playerId, personality } = payload as { playerId: string; personality: StrategyBotPersonality };
        const updated = hostStateRef.current.players.map((p) =>
          p.id === playerId ? { ...p, botPersonality: personality } : p
        );
        setPlayers(updated);
        persistStrategyRosterIfApplicable(updated, hostStateRef.current.settings.gameId);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      } else if (type === 'UPDATE_BOT' && isAuthorizedController(envelope.senderId)) {
        const { botId, patch } = payload as {
          botId: string;
          patch: Partial<Pick<Player, 'name' | 'avatar' | 'color' | 'botPersonality' | 'team'>>;
        };
        const updated = hostStateRef.current.players.map((p) =>
          p.id === botId && p.isBot ? { ...p, ...patch } : p
        );
        setPlayers(updated);
        persistStrategyRosterIfApplicable(updated, hostStateRef.current.settings.gameId);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      } else if (type === 'RESTORE_STRATEGY_BOTS' && isAuthorizedController(envelope.senderId)) {
        const { bots } = payload as { bots: Player[] };
        if (Array.isArray(bots)) {
          const nonBots = hostStateRef.current.players.filter((p) => !p.isBot);
          const updated = [...nonBots, ...bots.filter((b) => b && b.isBot)];
          setPlayers(updated);
          persistStrategyRosterIfApplicable(updated, hostStateRef.current.settings.gameId);
          hostBroadcastRoomUpdate(
            updated,
            hostStateRef.current.settings,
            hostStateRef.current.spectrum,
            hostStateRef.current.cipher,
            hostStateRef.current.sketch
          );
        }
      } else if (type === 'UPDATE_SETTINGS') {
        if (isAuthorizedController(envelope.senderId)) {
          const patch = payload as Partial<RoomSettings>;
          if (typeof patch.collectTraces === 'boolean') {
            setRoomCollectTraces(patch.collectTraces);
          }
          const updated = { ...hostStateRef.current.settings, ...patch };
          setRoomSettings(updated);
          hostBroadcastRoomUpdate(
            hostStateRef.current.players,
            updated,
            hostStateRef.current.spectrum,
            hostStateRef.current.cipher,
            hostStateRef.current.sketch
          );
        }
      } else if (type === 'START_GAME') {
        if (isAuthorizedController(envelope.senderId)) {
          startActiveGameOnHost();
        }
      } else if (type === 'RETURN_TO_LOBBY') {
        if (isAuthorizedController(envelope.senderId)) {
          setSpectrumState(null);
          setCipherState(null);
          setSketchState(null);
          setBiddingWarState(null);
          setCancelOutState(null);
          setPoisonPillState(null);
          hostBroadcastRoomUpdate(
            hostStateRef.current.players,
            hostStateRef.current.settings,
            null,
            null,
            null,
            null,
            null,
            null
          );
        }
      }
    }
  };

  const recordedHostTracesRef = useRef<Set<string>>(new Set());

  // Host-side aggregation of opted-in human drawings + human-validated guess/vote outcomes on CHAIN_REVEAL
  useEffect(() => {
    if (!isHost || !sketchState || sketchState.phase !== 'CHAIN_REVEAL') return;

    const collected = collectConsentedChainTraces(
      sketchState,
      players,
      !!roomSettings.collectTraces
    );
    collected.forEach(({ dedupeKey, record }) => {
      if (recordedHostTracesRef.current.has(dedupeKey)) return;
      recordedHostTracesRef.current.add(dedupeKey);
      saveLocalTrace(record);
    });
  }, [isHost, sketchState?.phase, sketchState?.roundNumber, sketchState?.chains, players]);

  // Bidding War Bot Coordinator on Host
  useEffect(() => {
    if (!isHost || !biddingWarState) return;
    const { phase, activePlayerId, roundNumber } = biddingWarState;

    if (phase === 'FIRST_BID' || phase === 'COUNTER_BID' || phase === 'WAR_BIDDING') {
      const actor = players.find((p) => p.id === activePlayerId);
      if (actor?.isBot) {
        const t = setTimeout(() => {
          const cur = hostStateRef.current.biddingWar;
          if (!cur || cur.activePlayerId !== actor.id) return;
          const act = pickBiddingWarBotAction(cur, actor.id);
          if (act) dispatchBiddingWarAction(act);
        }, 900);
        return () => clearTimeout(t);
      }
    }
    if (phase === 'ROUND_REVEAL' || phase === 'WAR_REVEAL') {
      const t = setTimeout(() => {
        const cur = hostStateRef.current.biddingWar;
        if (cur && (cur.phase === 'ROUND_REVEAL' || cur.phase === 'WAR_REVEAL') && cur.roundNumber === roundNumber) {
          dispatchBiddingWarAction({ type: 'NEXT_ROUND' });
        }
      }, 30000);
      return () => clearTimeout(t);
    }
  }, [isHost, biddingWarState?.phase, biddingWarState?.roundNumber, biddingWarState?.activePlayerId, biddingWarState?.warCurrentBid]);

  // Cancel-Out Bot Coordinator on Host
  useEffect(() => {
    if (!isHost || !cancelOutState) return;
    let cancelled = false;
    if (cancelOutState.phase === 'HINTING') {
      const pendingConnectedHumans = players
        .filter(
          (p) =>
            !p.isBot &&
            p.role === 'player' &&
            p.connected &&
            cancelOutState.playerOrder.includes(p.id) &&
            p.id !== cancelOutState.currentGuesserId &&
            cancelOutState.submittedHints[p.id] === undefined
        )
        .map((p) => p.id);

      const bots = players.filter(
        (p) =>
          p.isBot &&
          cancelOutState.playerOrder.includes(p.id) &&
          p.id !== cancelOutState.currentGuesserId &&
          cancelOutState.submittedHints[p.id] === undefined &&
          shouldChaosBotActNow(p, pendingConnectedHumans)
      );
      const timers = bots.map((bot, idx) =>
        setTimeout(() => {
          const cur = hostStateRef.current.cancelOut;
          if (!cur || cur.phase !== 'HINTING' || cur.submittedHints[bot.id] !== undefined) return;
          const bType: BotType = bot.botType || 'chaos';
          const effectiveKey = bType === 'gemini' ? geminiApiKey : undefined;
          const effectiveModel = bot.botModel || bot.botCreativeModel || geminiCreativeModel || geminiModel;
          botService
            .generateCancelOutHint(
              bType,
              cur.targetWord,
              effectiveKey,
              effectiveModel,
              bot.systemPrompt,
              bot.botThinkingLevel || geminiThinkingLevel
            )
            .then((res) => {
              if (cancelled) return;
              const latest = hostStateRef.current.cancelOut;
              if (!latest || latest.phase !== 'HINTING' || latest.roundNumber !== cur.roundNumber) return;
              if (latest.submittedHints[bot.id] !== undefined) return;
              dispatchCancelOutAction({ type: 'SUBMIT_HINT', playerId: bot.id, hint: res.hint });
            })
            .catch(() => {
              if (cancelled) return;
              const latest = hostStateRef.current.cancelOut;
              if (!latest || latest.phase !== 'HINTING' || latest.roundNumber !== cur.roundNumber) return;
              if (latest.submittedHints[bot.id] !== undefined) return;
              dispatchCancelOutAction({
                type: 'SUBMIT_HINT',
                playerId: bot.id,
                hint: pickChaosCancelOutHint(latest.targetWord)
              });
            });
        }, 700 + idx * 300)
      );
      return () => {
        cancelled = true;
        timers.forEach(clearTimeout);
      };
    }
    if (cancelOutState.phase === 'CANCEL_REVEAL') {
      const revealDelayMs = Math.max(900, cancelOutState.evaluatedHints.length * 520 + 600);
      const t = setTimeout(() => {
        const cur = hostStateRef.current.cancelOut;
        if (!cur || cur.phase !== 'CANCEL_REVEAL' || cur.roundNumber !== cancelOutState.roundNumber) return;
        dispatchCancelOutAction({ type: 'START_GUESSING' });
      }, revealDelayMs);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }
    if (cancelOutState.phase === 'GUESSING') {
      const guesser = players.find((p) => p.id === cancelOutState.currentGuesserId);
      if (guesser?.isBot) {
        const t = setTimeout(() => {
          const cur = hostStateRef.current.cancelOut;
          if (!cur || cur.phase !== 'GUESSING') return;
          // NEVER pass cancelled words to the guesser — only surviving hints & cancelled count!
          const survivingHints = cur.evaluatedHints.filter((h) => !h.cancelled).map((h) => h.raw);
          const cancelledCount = cur.evaluatedHints.filter((h) => h.cancelled).length;
          const bType: BotType = guesser.botType || 'chaos';
          const effectiveKey = bType === 'gemini' ? geminiApiKey : undefined;
          const effectiveModel = guesser.botModel || geminiModel;
          const deckWords = getCancelOutDeckWords(cur.deck || 'easy');
          botService
            .generateCancelOutGuess(
              bType,
              survivingHints,
              cancelledCount,
              deckWords,
              effectiveKey,
              effectiveModel,
              guesser.systemPrompt,
              guesser.botThinkingLevel || geminiThinkingLevel
            )
            .then((res) => {
              if (cancelled) return;
              const latest = hostStateRef.current.cancelOut;
              if (!latest || latest.phase !== 'GUESSING' || latest.roundNumber !== cur.roundNumber) return;
              dispatchCancelOutAction({
                type: 'SUBMIT_GUESS',
                playerId: guesser.id,
                guess: res.guess
              });
            })
            .catch(() => {
              if (cancelled) return;
              const latest = hostStateRef.current.cancelOut;
              if (!latest || latest.phase !== 'GUESSING' || latest.roundNumber !== cur.roundNumber) return;
              const fallback =
                deckWords[Math.floor(Math.random() * deckWords.length)] || 'PASS';
              dispatchCancelOutAction({
                type: 'SUBMIT_GUESS',
                playerId: guesser.id,
                guess: fallback
              });
            });
        }, 900);
        return () => {
          cancelled = true;
          clearTimeout(t);
        };
      }
    }
  }, [
    isHost,
    cancelOutState?.phase,
    cancelOutState?.roundNumber,
    Object.keys(cancelOutState?.submittedHints || {}).join(','),
    players.map((p) => `${p.id}:${p.connected}:${p.isBot}`).join(',')
  ]);

  // Poison Pill Bot Coordinator on Host
  useEffect(() => {
    if (!isHost || !poisonPillState) return;
    if (poisonPillState.phase === 'FIRST_PLACE') {
      const bots = players.filter(
        (p) => p.isBot && poisonPillState.playerStates[p.id] && !poisonPillState.playerStates[p.id].eliminated && poisonPillState.playerStates[p.id].stack.length === 0
      );
      const timers = bots.map((bot, idx) =>
        setTimeout(() => {
          const cur = hostStateRef.current.poisonPill;
          if (!cur || cur.phase !== 'FIRST_PLACE') return;
          const act = pickPoisonPillBotAction(cur, bot.id, bot.botPersonality || 'balanced');
          if (act) dispatchPoisonPillAction(act);
        }, 700 + idx * 250)
      );
      return () => timers.forEach(clearTimeout);
    }
    if (poisonPillState.phase === 'ACTION' || poisonPillState.phase === 'BIDDING' || poisonPillState.phase === 'FLIPPING') {
      const actorId = poisonPillState.phase === 'FLIPPING' ? poisonPillState.highBidderId : poisonPillState.activePlayerId;
      const actor = players.find((p) => p.id === actorId);
      if (actor?.isBot) {
        const t = setTimeout(() => {
          const cur = hostStateRef.current.poisonPill;
          if (!cur) return;
          const act = pickPoisonPillBotAction(cur, actor.id, actor.botPersonality || 'balanced');
          if (act) dispatchPoisonPillAction(act);
        }, 900);
        return () => clearTimeout(t);
      }
    }
    if (poisonPillState.phase === 'ROUND_END') {
      const t = setTimeout(() => {
        const cur = hostStateRef.current.poisonPill;
        if (cur && cur.phase === 'ROUND_END' && cur.roundNumber === poisonPillState.roundNumber) {
          dispatchPoisonPillAction({ type: 'NEXT_ROUND' });
        }
      }, 30000);
      return () => clearTimeout(t);
    }
  }, [
    isHost,
    poisonPillState?.phase,
    poisonPillState?.roundNumber,
    poisonPillState?.activePlayerId,
    poisonPillState?.safeFlipped,
    poisonPillState?.currentBid
  ]);

  const startActiveGameOnHost = () => {
    const currentPlayers = hostStateRef.current.players;
    const currentSettings = hostStateRef.current.settings;
    const { activeSeats } = partitionPlayersForGame(currentPlayers, currentSettings.gameId);
    if (currentSettings.gameId === 'spectrum') {
      const initial = initSpectrumGameState(activeSeats);
      setSpectrumState(initial);
      setCipherState(null);
      setSketchState(null);
      setBiddingWarState(null);
      setCancelOutState(null);
      setPoisonPillState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, initial, null, null, null, null, null);
    } else if (currentSettings.gameId === 'cipher') {
      cipherChatStoreRef.current = {};
      cipherChatRevealedRef.current = false;
      setCipherChatMessages({});
      const initial = initCipherGameState(
        activeSeats,
        currentSettings.cipherConsensusMode || 'rotating'
      );
      setCipherState(initial);
      setSpectrumState(null);
      setSketchState(null);
      setBiddingWarState(null);
      setCancelOutState(null);
      setPoisonPillState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, null, initial, null, null, null, null);
    } else if (currentSettings.gameId === 'sketch') {
      const initial = initSketchGameState(
        activeSeats,
        currentSettings.sketchMode || 'pass_and_bluff',
        1,
        {},
        currentSettings.sketchDecks
      );
      setSketchState(initial);
      setSpectrumState(null);
      setCipherState(null);
      setBiddingWarState(null);
      setCancelOutState(null);
      setPoisonPillState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, null, null, initial, null, null, null);
    } else if (currentSettings.gameId === 'bidding_war') {
      const personalities: Record<string, StrategyBotPersonality> = {};
      activeSeats.forEach((p) => {
        if (p.isBot) personalities[p.id] = p.botPersonality || (p.botType === 'chaos' ? 'chaos' : 'balanced');
      });
      const initial = initBiddingWarState(activeSeats, personalities);
      setBiddingWarState(initial);
      setSpectrumState(null);
      setCipherState(null);
      setSketchState(null);
      setCancelOutState(null);
      setPoisonPillState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, null, null, null, initial, null, null);
    } else if (currentSettings.gameId === 'cancel_out') {
      const rounds = currentSettings.cancelOutRounds || Math.max(4, activeSeats.length * 2);
      const initial = initCancelOutState(activeSeats, rounds, currentSettings.cancelOutDeck || 'easy');
      setCancelOutState(initial);
      setSpectrumState(null);
      setCipherState(null);
      setSketchState(null);
      setBiddingWarState(null);
      setPoisonPillState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, null, null, null, null, initial, null);
    } else if (currentSettings.gameId === 'poison_pill') {
      const initial = initPoisonPillState(activeSeats);
      setPoisonPillState(initial);
      setSpectrumState(null);
      setCipherState(null);
      setSketchState(null);
      setBiddingWarState(null);
      setCancelOutState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, null, null, null, null, null, initial);
    }
  };

  // Host: Spectrum State Machine
  const processSpectrumActionOnHost = (action: SpectrumAction) => {
    const current = hostStateRef.current.spectrum;
    if (!current) return;

    switch (action.type) {
      case 'SUBMIT_CLUE': {
        const next: SpectrumGameState = {
          ...current,
          phase: 'GUESSING',
          clue: action.clue,
          clueReasoning: action.reasoning,
          guesses: {}
        };
        setSpectrumState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, next, null);
        break;
      }
      case 'REDRAW_CARD': {
        const next: SpectrumGameState = {
          ...current,
          currentCard: getRandomCard([current.currentCard?.id || '']),
          redrawsUsed: current.redrawsUsed + 1
        };
        setSpectrumState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, next, null);
        break;
      }
      case 'UPDATE_GUESS': {
        const next: SpectrumGameState = {
          ...current,
          guesses: {
            ...current.guesses,
            [action.playerId]: {
              playerId: action.playerId,
              guess: action.guess,
              lockedIn: current.guesses[action.playerId]?.lockedIn || false,
              reasoning: action.reasoning || current.guesses[action.playerId]?.reasoning
            }
          }
        };
        setSpectrumState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, next, null);
        break;
      }
      case 'LOCK_IN_GUESS': {
        const existingGuess = current.guesses[action.playerId]?.guess;
        const finalGuess = action.guess !== undefined ? action.guess : (existingGuess ?? 50);
        const updatedGuesses = {
          ...current.guesses,
          [action.playerId]: {
            ...current.guesses[action.playerId],
            playerId: action.playerId,
            guess: finalGuess,
            lockedIn: true,
            lockedInAt: Date.now(),
            reasoning: action.reasoning || current.guesses[action.playerId]?.reasoning
          }
        };

        const guesserPlayers = hostStateRef.current.players.filter(
          p => (p.role === 'player' || p.isBot) && (p.connected || p.isBot) && p.id !== current.currentClueGiverId
        );
        const allLocked = guesserPlayers.every(p => updatedGuesses[p.id]?.lockedIn);

        let next: SpectrumGameState = {
          ...current,
          guesses: updatedGuesses
        };

        // If everyone locked in, auto trigger reveal!
        if (allLocked && guesserPlayers.length > 0) {
          const roundScore = evaluateRoundScores(next);
          const updatedScores = { ...next.scores };

          // Award clue giver
          updatedScores[current.currentClueGiverId] =
            (updatedScores[current.currentClueGiverId] || 0) + roundScore.clueGiverPoints;

          // Award guessers
          Object.entries(roundScore.guesserPoints).forEach(([pid, pts]) => {
            updatedScores[pid] = (updatedScores[pid] || 0) + pts;
          });

          next = {
            ...next,
            phase: 'REVEAL',
            scores: updatedScores,
            roundHistory: [roundScore, ...next.roundHistory]
          };
        }

        setSpectrumState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, next, null);
        break;
      }
      case 'TRIGGER_REVEAL': {
        const roundScore = evaluateRoundScores(current);
        const updatedScores = { ...current.scores };
        updatedScores[current.currentClueGiverId] =
          (updatedScores[current.currentClueGiverId] || 0) + roundScore.clueGiverPoints;

        Object.entries(roundScore.guesserPoints).forEach(([pid, pts]) => {
          updatedScores[pid] = (updatedScores[pid] || 0) + pts;
        });

        const next: SpectrumGameState = {
          ...current,
          phase: 'REVEAL',
          scores: updatedScores,
          roundHistory: [roundScore, ...current.roundHistory]
        };
        setSpectrumState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, next, null);
        break;
      }
      case 'NEXT_ROUND': {
        const activePlayers = hostStateRef.current.players.filter(p => (p.role === 'player' || p.isBot) && (p.connected || p.isBot));
        const currentIndex = activePlayers.findIndex(p => p.id === current.currentClueGiverId);
        const nextGiverIndex = (currentIndex + 1) % (activePlayers.length || 1);
        const nextGiverId = activePlayers[nextGiverIndex]?.id || '';

        const next: SpectrumGameState = {
          ...current,
          phase: 'WAITING_FOR_CLUE',
          roundNumber: current.roundNumber + 1,
          currentClueGiverId: nextGiverId,
          currentCard: getRandomCard(current.roundHistory.map(r => r.card.id)),
          secretTarget: generateRandomTarget(),
          clue: '',
          clueReasoning: undefined,
          guesses: {},
          redrawsUsed: 0
        };
        setSpectrumState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, next, null);
        break;
      }
      case 'RESET_GAME': {
        const next = initSpectrumGameState(hostStateRef.current.players);
        setSpectrumState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, next, null);
        break;
      }
    }
  };

  // Host: Cipher State Machine (Round 1 sequential no-intercept; Round 2+ simultaneous parallel + majority vote)
  const deliverCipherChatMessageOnHost = (msg: CipherChatMessage) => {
    const currentCipher = hostStateRef.current.cipher;
    if (!currentCipher) return;
    const key = makeChatThreadKey(msg.roundNumber, msg.team, msg.kind);
    const existing = cipherChatStoreRef.current[key] || [];
    const nextList = [...existing, msg].slice(-CIPHER_CHAT_MAX_PER_THREAD);
    cipherChatStoreRef.current = { ...cipherChatStoreRef.current, [key]: nextList };

    const recipients = getAllowedChatRecipients(
      currentCipher,
      hostStateRef.current.players,
      msg.team,
      msg.kind
    );
    const hostId = peerService.getLocalPlayerId();
    if (recipients.includes(hostId)) {
      setCipherChatMessages((prev) => {
        const cur = prev[key] || [];
        if (cur.some((m) => m.id === msg.id)) return prev;
        return { ...prev, [key]: [...cur, msg].slice(-CIPHER_CHAT_MAX_PER_THREAD) };
      });
    }
    recipients.forEach((pid) => {
      if (pid === hostId) return;
      peerService.sendToPeer(pid, {
        type: 'CIPHER_CHAT_MESSAGE',
        senderId: hostId,
        timestamp: Date.now(),
        payload: msg
      });
    });
  };

  const handleCipherChatSendOnHost = (
    senderId: string,
    team: TeamId,
    kind: CipherChatKind,
    text: string
  ) => {
    const currentCipher = hostStateRef.current.cipher;
    if (!currentCipher || currentCipher.phase === 'GAME_OVER' || currentCipher.phase === 'ROUND_REVEAL') return;

    const allowed = getAllowedChatRecipients(currentCipher, hostStateRef.current.players, team, kind);
    if (!allowed.includes(senderId)) return;

    const now = Date.now();
    if (now - (cipherChatLastSentRef.current[senderId] || 0) < 400) return;
    cipherChatLastSentRef.current[senderId] = now;

    const sender = hostStateRef.current.players.find((p) => p.id === senderId);
    const msg = buildChatMessage({
      roundNumber: currentCipher.roundNumber,
      team,
      kind,
      senderId,
      senderName: sender?.name || 'Player',
      text
    });
    if (!msg) return;
    deliverCipherChatMessageOnHost(msg);
  };

  const handleCipherAskBotsOnHost = async (
    senderId: string,
    team: TeamId,
    kind: CipherChatKind
  ) => {
    const currentCipher = hostStateRef.current.cipher;
    if (!currentCipher || currentCipher.phase === 'GAME_OVER' || currentCipher.phase === 'ROUND_REVEAL') return;

    const allowed = getAllowedChatRecipients(currentCipher, hostStateRef.current.players, team, kind);
    if (!allowed.includes(senderId)) return;

    const roundAtRequest = currentCipher.roundNumber;
    const targetTeam: TeamId = kind === 'intercept' ? (team === 'white' ? 'black' : 'white') : team;
    const targetTurn = currentCipher.parallelTurns ? currentCipher.parallelTurns[targetTeam] : currentCipher.currentTurn;
    if (!targetTurn || !targetTurn.cluesSubmitted) return;

    const ownTurn = currentCipher.parallelTurns ? currentCipher.parallelTurns[team] : currentCipher.currentTurn;
    const onTeamBots = hostStateRef.current.players.filter((p) => {
      if (!p.isBot || p.team !== team) return false;
      if (kind === 'decrypt' && ownTurn?.encryptorId === p.id) return false;
      return true;
    });
    if (onTeamBots.length === 0) return;

    const key = makeChatThreadKey(roundAtRequest, team, kind);
    setCipherChatAsking((prev) => ({ ...prev, [key]: true }));

    try {
      const existingChat = (cipherChatStoreRef.current[key] || [])
        .slice(-8)
        .map((m) => `${m.senderName}: ${m.text}`)
        .join('\n');

      for (const bot of onTeamBots) {
        const botModel = bot.botModel || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
        const thinking = bot.botThinkingLevel || hostStateRef.current.thinkingLevel;
        const targetState = targetTeam === 'white' ? currentCipher.whiteTeam : currentCipher.blackTeam;
        const ownState = team === 'white' ? currentCipher.whiteTeam : currentCipher.blackTeam;

        let res: { guess: [number, number, number]; reasoning?: string };
        try {
          res =
            kind === 'intercept'
              ? await botService.generateCipherInterceptGuess(
                  bot.botType || 'chaos',
                  targetTurn.clues,
                  targetState.clueHistory,
                  hostStateRef.current.apiKey,
                  botModel,
                  bot.systemPrompt,
                  thinking,
                  ownState.opponentNotes,
                  existingChat || undefined
                )
              : await botService.generateCipherDecryptGuess(
                  bot.botType || 'chaos',
                  targetTurn.clues,
                  ownState.keywords,
                  hostStateRef.current.apiKey,
                  botModel,
                  bot.systemPrompt,
                  thinking,
                  ownState.clueHistory,
                  existingChat || undefined
                );
        } catch {
          res = { guess: generateRandomCipherCode(), reasoning: 'Could not reach model — throwing a dart.' };
        }

        const postCipher = hostStateRef.current.cipher;
        if (!postCipher || postCipher.roundNumber !== roundAtRequest || postCipher.phase === 'GAME_OVER' || postCipher.phase === 'ROUND_REVEAL') {
          return;
        }

        const msg = buildChatMessage({
          roundNumber: roundAtRequest,
          team,
          kind,
          senderId: bot.id,
          senderName: bot.name,
          isBot: true,
          text: res.reasoning || `I suggest [${res.guess.join('-')}].`,
          suggestedGuess: res.guess
        });
        if (msg) deliverCipherChatMessageOnHost(msg);
      }
    } finally {
      setCipherChatAsking((prev) => ({ ...prev, [key]: false }));
    }
  };

  const processCipherActionOnHost = (action: CipherAction) => {
    const current = hostStateRef.current.cipher;
    if (!current) return;
    if (action.type === 'RESET_CIPHER') {
      cipherChatStoreRef.current = {};
      cipherChatRevealedRef.current = false;
      setCipherChatMessages({});
    }
    const next = reduceCipherAction(current, action, hostStateRef.current.players);
    if (next === current) return;
    recordDebugLog('cipher', `action:${action.type}`, {
      round: next.roundNumber,
      phase: next.phase,
      consensusMode: next.consensusMode
    });
    setCipherState(next);
    hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);

    // Reveal ALL team chat threads ONLY at GAME_OVER (never between rounds)
    if (next.phase === 'GAME_OVER' && !cipherChatRevealedRef.current) {
      cipherChatRevealedRef.current = true;
      const archive = cipherChatStoreRef.current;
      setCipherChatMessages({ ...archive });
      peerService.broadcast({
        type: 'CIPHER_CHAT_REVEAL',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: archive
      });
    }
  };

  // Host: Sketch State Machine
  const processSketchActionOnHost = (action: SketchAction) => {
    const current = hostStateRef.current.sketch;
    if (!current) return;
    const next = applySketchAction(current, action, hostStateRef.current.players);
    if (next === current) return;
    setSketchState(next);
    hostBroadcastRoomUpdate(
      hostStateRef.current.players,
      hostStateRef.current.settings,
      null,
      null,
      next
    );
  };

  const canControlLobby = getCanControlLobby(players, localPlayer, isHost);

  const persistStrategyRosterIfApplicable = (
    updatedPlayers: Player[],
    gameId: RoomSettings['gameId']
  ) => {
    if (GAME_META[gameId]?.botKind !== 'strategy') return;
    const templates: SavedBotTemplate[] = updatedPlayers
      .filter((p) => p.isBot)
      .map((p) => ({
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        personality: p.botPersonality || (p.botType === 'chaos' ? 'chaos' : 'balanced')
      }));
    saveStrategyBotsForGame(gameId, templates);
  };

  const addBot = (
    type: BotType,
    team: TeamId = 'white',
    model?: string,
    systemPrompt?: string,
    name?: string,
    creativeModel?: string,
    thinkingLevel?: ThinkingPreference,
    botPersonality?: StrategyBotPersonality
  ) => {
    if (!canControlLobby) return;
    const ownerId = localPlayer?.id || peerService.getLocalPlayerId();
    const resolvedPersonality: StrategyBotPersonality =
      botPersonality || (type === 'chaos' ? 'chaos' : 'balanced');
    const persMeta = getStrategyPersonalityMeta(resolvedPersonality);
    const savedOverride =
      type === 'strategy' ? loadSavedBotProfiles()[resolvedPersonality] : undefined;
    const botId = `bot-${type}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const botModel = model || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
    const cleanModelName = botModel.replace(/^models\//, '').replace(/^gemini-/, '');
    const defaultName =
      type === 'strategy'
        ? savedOverride?.name || persMeta.defaultName
        : type === 'gemini'
        ? `Gemini (${cleanModelName})`
        : type === 'local'
        ? 'Local AI (bge-small)'
        : 'Guess Goblin (Chaos)';

    const newBot: Player = {
      id: botId,
      name: name?.trim() || defaultName,
      avatar:
        type === 'strategy'
          ? savedOverride?.avatar || persMeta.icon
          : type === 'gemini'
          ? '🤖'
          : type === 'local'
          ? '🧠'
          : '🎲',
      color:
        type === 'strategy'
          ? savedOverride?.color || persMeta.color
          : type === 'gemini'
          ? '#2b5b6c'
          : type === 'local'
          ? '#3f7e7d'
          : '#c83e2b',
      role: 'player',
      team,
      isHost: false,
      connected: true,
      ready: true,
      isBot: true,
      botType: type,
      botPersonality: resolvedPersonality,
      botModel: type === 'gemini' ? botModel : type === 'local' ? 'bge-small' : undefined,
      botCreativeModel: type === 'gemini' ? creativeModel || undefined : undefined,
      botThinkingLevel: type === 'gemini' ? thinkingLevel || undefined : undefined,
      ownerId,
      systemPrompt: systemPrompt?.trim() || undefined
    };

    if (isHost) {
      if (type === 'local') {
        // Lazy-load model and precomputed clue bank in the background on host only
        localBotService.ensureLoaded().catch(() => {});
      }
      const updated = [...hostStateRef.current.players, newBot];
      setPlayers(updated);
      persistStrategyRosterIfApplicable(updated, hostStateRef.current.settings.gameId);
      hostBroadcastRoomUpdate(updated, hostStateRef.current.settings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'ADD_BOT',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: newBot
      });
    }
  };

  const restoreSavedStrategyBots = (targetGameId?: RoomSettings['gameId']) => {
    if (!canControlLobby) return;
    const gId = targetGameId || hostStateRef.current.settings.gameId;
    if (GAME_META[gId]?.botKind !== 'strategy') return;
    const saved = loadSavedStrategyBots(gId);
    if (saved.length === 0) return;

    const ownerId = localPlayer?.id || peerService.getLocalPlayerId();
    const restored: Player[] = saved.map((tpl, idx) => ({
      id: `bot-strategy-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      name: tpl.name,
      avatar: tpl.avatar,
      color: tpl.color,
      role: 'player',
      team: 'white',
      isHost: false,
      connected: true,
      ready: true,
      isBot: true,
      botType: 'strategy',
      botPersonality: tpl.personality,
      ownerId
    }));

    if (isHost) {
      const nonBots = hostStateRef.current.players.filter((p) => !p.isBot);
      const updated = [...nonBots, ...restored];
      setPlayers(updated);
      hostBroadcastRoomUpdate(updated, hostStateRef.current.settings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'RESTORE_STRATEGY_BOTS',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { bots: restored }
      });
    }
  };

  const updateBot = (
    botId: string,
    patch: Partial<Pick<Player, 'name' | 'avatar' | 'color' | 'botPersonality' | 'team'>>
  ) => {
    if (!canControlLobby) return;
    const target = (isHost ? hostStateRef.current.players : players).find((p) => p.id === botId);
    if (target && (target.botType === 'strategy' || GAME_META[roomSettings.gameId]?.botKind === 'strategy')) {
      const nextPersonality = patch.botPersonality || target.botPersonality || 'balanced';
      saveBotProfileOverride(nextPersonality, {
        name: patch.name ?? target.name,
        avatar: patch.avatar ?? target.avatar,
        color: patch.color ?? target.color
      });
    }
    if (isHost) {
      const updated = hostStateRef.current.players.map((p) =>
        p.id === botId && p.isBot ? { ...p, ...patch } : p
      );
      setPlayers(updated);
      persistStrategyRosterIfApplicable(updated, hostStateRef.current.settings.gameId);
      hostBroadcastRoomUpdate(updated, hostStateRef.current.settings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'UPDATE_BOT',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { botId, patch }
      });
    }
  };

  const removeBot = (botId: string) => {
    if (!canControlLobby) return;
    if (isHost) {
      const updated = hostStateRef.current.players.filter(p => p.id !== botId);
      setPlayers(updated);
      persistStrategyRosterIfApplicable(updated, hostStateRef.current.settings.gameId);
      hostBroadcastRoomUpdate(updated, hostStateRef.current.settings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'REMOVE_BOT',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { botId }
      });
    }
  };

  const setPlayerTeam = (playerId: string, team: TeamId) => {
    if (!canControlLobby) return;
    if (isHost) {
      const updated = hostStateRef.current.players.map(p => (p.id === playerId ? { ...p, team } : p));
      setPlayers(updated);
      hostBroadcastRoomUpdate(updated, roomSettings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'SET_PLAYER_TEAM',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { playerId, team }
      });
    }
  };

  const setBotPersonality = (playerId: string, personality: StrategyBotPersonality) => {
    if (!canControlLobby) return;
    if (isHost) {
      const updated = hostStateRef.current.players.map((p) =>
        p.id === playerId ? { ...p, botPersonality: personality } : p
      );
      setPlayers(updated);
      persistStrategyRosterIfApplicable(updated, hostStateRef.current.settings.gameId);
      hostBroadcastRoomUpdate(updated, hostStateRef.current.settings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'SET_BOT_PERSONALITY',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { playerId, personality }
      });
    }
  };

  const scheduleBotDowngrade = (ownerId: string) => {
    if (!ownerId) return;
    cancelBotDowngradeTimer(ownerId);
    const hasOwnedGemini = hostStateRef.current.players.some(
      (p) => p.isBot && p.botType === 'gemini' && p.ownerId === ownerId
    );
    if (!hasOwnedGemini) return;
    const t = setTimeout(() => {
      botDowngradeTimersRef.current.delete(ownerId);
      if (!peerService.getIsHost()) return;
      const owner = hostStateRef.current.players.find((p) => p.id === ownerId);
      if (owner && owner.connected) return; // Reconnected in time!
      const updated = downgradeOrphanedBots(hostStateRef.current.players, ownerId);
      setPlayers(updated);
      hostBroadcastRoomUpdate(
        updated,
        hostStateRef.current.settings,
        hostStateRef.current.spectrum,
        hostStateRef.current.cipher,
        hostStateRef.current.sketch,
        hostStateRef.current.biddingWar,
        hostStateRef.current.cancelOut,
        hostStateRef.current.poisonPill
      );
    }, 30000);
    botDowngradeTimersRef.current.set(ownerId, t);
  };

  const kickPlayerOnHost = (targetPlayerId: string) => {
    if (!peerService.getIsHost() || !targetPlayerId) return;
    const hostId = peerService.getLocalPlayerId();
    if (targetPlayerId === hostId) return;
    const target = hostStateRef.current.players.find((p) => p.id === targetPlayerId);
    if (!target || target.isHost) return;

    cancelBotDowngradeTimer(targetPlayerId);
    if (!target.isBot) {
      peerService.sendToPeer(targetPlayerId, {
        type: 'KICK',
        senderId: hostId,
        timestamp: Date.now(),
        payload: { reason: 'You were removed from the room by the host.' }
      });
      setTimeout(() => {
        peerService.evictConnection(targetPlayerId, true);
      }, 80);
    }

    const updated = hostStateRef.current.players.filter((p) => p.id !== targetPlayerId);
    setPlayers(updated);
    hostBroadcastRoomUpdate(
      updated,
      hostStateRef.current.settings,
      hostStateRef.current.spectrum,
      hostStateRef.current.cipher,
      hostStateRef.current.sketch,
      hostStateRef.current.biddingWar,
      hostStateRef.current.cancelOut,
      hostStateRef.current.poisonPill
    );
  };

  const kickPlayer = (targetPlayerId: string) => {
    if (!canControlLobby || !targetPlayerId) return;
    if (targetPlayerId === localPlayer?.id) return;
    if (isHost) {
      kickPlayerOnHost(targetPlayerId);
    } else {
      peerService.sendToHost({
        type: 'KICK_PLAYER',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { playerId: targetPlayerId }
      });
    }
  };

  const attemptClientRejoin = async (
    reason = 'Reconnecting to room...',
    allowFailoverOnExhaust = false
  ) => {
    if (
      peerService.getIsHost() ||
      intentionalDisconnectRef.current ||
      !roomCodeRef.current ||
      !localPlayerRef.current ||
      reconnectInFlightRef.current
    ) {
      return;
    }

    const code = roomCodeRef.current;
    const attempt = reconnectAttemptRef.current;
    const backoffMs = [900, 2000, 3800, 6000];

    if (attempt >= backoffMs.length) {
      if (allowFailoverOnExhaust) {
        const departingHost = hostStateRef.current.players.find((p) => p.isHost);
        const departingHostId = departingHost?.id || '';
        const elected = pickNextHostId(hostStateRef.current.players, departingHostId);
        if (elected) {
          void executeHostFailover(
            departingHostId,
            elected,
            hostStateRef.current.players,
            hostStateRef.current.settings,
            {
              spectrum: hostStateRef.current.spectrum,
              cipher: hostStateRef.current.cipher,
              sketch: hostStateRef.current.sketch,
              biddingWar: hostStateRef.current.biddingWar,
              cancelOut: hostStateRef.current.cancelOut,
              poisonPill: hostStateRef.current.poisonPill
            },
            false
          );
          return;
        }
      }
      setStatusMessage('Connection lost. Tap Retry to reconnect.');
      return;
    }

    reconnectInFlightRef.current = true;
    reconnectAttemptRef.current = attempt + 1;
    setStatus('connecting');
    setStatusMessage(reason);

    try {
      const profile = buildReconnectProfile(localPlayerRef.current);
      await peerService.joinRoom(code, profile);
      const nextId = peerService.getLocalPlayerId();
      if (localPlayerRef.current && nextId) {
        setLocalPlayer((prev) => (prev ? { ...prev, id: nextId, connected: true } : prev));
      }
      reconnectAttemptRef.current = 0;
    } catch (err: any) {
      const errText = String(err?.type || err?.message || '').toLowerCase();
      const hostGone = errText.includes('peer-unavailable') || errText.includes('could not connect');
      // If host is gone and we've tried twice, trigger clean failover right away
      if (allowFailoverOnExhaust && hostGone && reconnectAttemptRef.current >= 2) {
        reconnectInFlightRef.current = false;
        const departingHost = hostStateRef.current.players.find((p) => p.isHost);
        const departingHostId = departingHost?.id || '';
        const elected = pickNextHostId(hostStateRef.current.players, departingHostId);
        if (elected) {
          void executeHostFailover(
            departingHostId,
            elected,
            hostStateRef.current.players,
            hostStateRef.current.settings,
            {
              spectrum: hostStateRef.current.spectrum,
              cipher: hostStateRef.current.cipher,
              sketch: hostStateRef.current.sketch,
              biddingWar: hostStateRef.current.biddingWar,
              cancelOut: hostStateRef.current.cancelOut,
              poisonPill: hostStateRef.current.poisonPill
            },
            false
          );
          return;
        }
      }

      if (!intentionalDisconnectRef.current && roomCodeRef.current) {
        const delay = backoffMs[Math.min(attempt, backoffMs.length - 1)];
        clearReconnectTimer();
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          void attemptClientRejoin(reason, allowFailoverOnExhaust);
        }, delay);
      }
    } finally {
      reconnectInFlightRef.current = false;
    }
  };

  const retryReconnect = () => {
    if (peerService.getIsHost() || !roomCodeRef.current) return;
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    void attemptClientRejoin('Reconnecting to room...', false);
  };

  const broadcastHandoffIfHost = (
    preferredHostId?: string,
    voluntaryHandoff = false,
    hostLeaving = false
  ) => {
    if (!peerService.getIsHost()) return;
    const departingHostId = peerService.getLocalPlayerId();
    const nextHostId = pickNextHostId(hostStateRef.current.players, departingHostId, preferredHostId);
    if (!nextHostId) return;
    peerService.broadcastRemoteOnly({
      type: 'HOST_HANDOFF',
      senderId: departingHostId,
      timestamp: Date.now(),
      payload: {
        departingHostId,
        nextHostId,
        voluntaryHandoff,
        hostLeaving,
        players: hostStateRef.current.players,
        settings: hostStateRef.current.settings,
        spectrumState: hostStateRef.current.spectrum,
        cipherState: hostStateRef.current.cipher,
        sketchState: hostStateRef.current.sketch,
        biddingWarState: hostStateRef.current.biddingWar,
        cancelOutState: hostStateRef.current.cancelOut,
        poisonPillState: hostStateRef.current.poisonPill
      }
    });
  };

  const executeHostFailover = async (
    departingHostId: string,
    electedHostId: string | null,
    snapshotPlayers: Player[],
    snapshotSettings: RoomSettings,
    snapshotStates: AllGameStates,
    voluntaryHandoff = false,
    hostLeaving = false
  ) => {
    const code = roomCodeRef.current;
    const myId = peerService.getLocalPlayerId();
    if (!code || !electedHostId) return;

    if (myId === electedHostId) {
      try {
        const newHostPeerId = await peerService.promoteToHost(code);
        const remappedStates = remapPlayerIdInAllGames(myId, newHostPeerId, snapshotStates);

        // If the previous host explicitly clicked Leave/Exit, drop them from the roster.
        // Otherwise keep every seat in place (marking non-host humans offline until they
        // reconnect via clientId in ~1.2s) so zero duplicates are created.
        const filteredSnapshot = hostLeaving
          ? snapshotPlayers.filter((p) => p.id !== departingHostId)
          : snapshotPlayers;

        const mappedPlayers = filteredSnapshot.map((p) => {
          if (p.id === myId) {
            return { ...p, id: newHostPeerId, isHost: true, connected: true };
          }
          if (p.isBot) {
            return {
              ...p,
              isHost: false,
              ownerId: p.ownerId === myId ? newHostPeerId : p.ownerId
            };
          }
          return { ...p, isHost: false, connected: false };
        });

        const nextPlayers = hostLeaving && departingHostId
          ? downgradeOrphanedBots(mappedPlayers, departingHostId)
          : mappedPlayers;

        const promotedSelf = nextPlayers.find((p) => p.id === newHostPeerId) || null;

        setIsHost(true);
        if (promotedSelf) setLocalPlayer(promotedSelf);
        setPlayers(nextPlayers);
        setRoomSettings(snapshotSettings);
        setSpectrumState(remappedStates.spectrum);
        setCipherState(remappedStates.cipher);
        setSketchState(remappedStates.sketch);
        setBiddingWarState(remappedStates.biddingWar);
        setCancelOutState(remappedStates.cancelOut);
        setPoisonPillState(remappedStates.poisonPill);
        hostBroadcastRoomUpdate(
          nextPlayers,
          snapshotSettings,
          remappedStates.spectrum,
          remappedStates.cipher,
          remappedStates.sketch,
          remappedStates.biddingWar,
          remappedStates.cancelOut,
          remappedStates.poisonPill
        );

        if (!voluntaryHandoff && !hostLeaving && departingHostId) {
          scheduleBotDowngrade(departingHostId);
        }
      } catch (err) {
        console.warn('Host promotion failed:', err);
      }
    } else if (localPlayerRef.current) {
      // Other surviving clients wait briefly for the new host to claim the room ID, then resume via clientId
      setStatus('connecting');
      setStatusMessage('Reconnecting to new host...');
      reconnectAttemptRef.current = 0;
      clearReconnectTimer();
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null;
        void attemptClientRejoin('Reconnecting to new host...', false);
      }, 1400);
    }
  };

  const passHostTo = (targetPlayerId: string) => {
    if (!isHost || !targetPlayerId || targetPlayerId === localPlayer?.id) return;
    broadcastHandoffIfHost(targetPlayerId, true);
    // Demote self to regular client and resume existing seat on the newly promoted host via clientId
    const code = roomCodeRef.current;
    const me = localPlayerRef.current;
    if (!code || !me) return;
    intentionalDisconnectRef.current = true;
    clearAllBotDowngradeTimers();
    peerService.disconnect();
    setIsHost(false);
    setLocalPlayer({ ...me, isHost: false });
    setStatus('connecting');
    setStatusMessage('Handing host role over...');
    setTimeout(() => {
      intentionalDisconnectRef.current = false;
      reconnectAttemptRef.current = 0;
      void attemptClientRejoin('Rejoining room as Display/Player...', false);
    }, 1300);
  };

  const createRoom = async (
    code: string,
    profile: PlayerProfile,
    settings?: Partial<RoomSettings>
  ): Promise<string> => {
    const finalSettings = { ...roomSettings, ...settings };
    setRoomSettings(finalSettings);
    const stableClientId = profile.clientId || getOrCreateClientId();

    const fullHostPlayer: Player = {
      ...profile,
      clientId: stableClientId,
      id: '',
      connected: true,
      isHost: true
    };

    const hostPeerId = await peerService.createRoom(code, { ...profile, clientId: stableClientId });
    fullHostPlayer.id = hostPeerId;

    hostStateRef.current.settings = finalSettings;
    hostStateRef.current.players = [fullHostPlayer];
    setIsHost(true);
    setRoomCode(code.toUpperCase());
    setLocalPlayer(fullHostPlayer);
    setPlayers([fullHostPlayer]);

    return hostPeerId;
  };

  const joinRoom = async (code: string, profile: PlayerProfile): Promise<void> => {
    const stableClientId = profile.clientId || getOrCreateClientId();
    const profileWithId: PlayerProfile = { ...profile, clientId: stableClientId };
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    setIsHost(false);
    setRoomCode(code.toUpperCase());

    const initialPlayer: Player = {
      ...profileWithId,
      id: '',
      connected: true,
      isHost: false
    };
    setLocalPlayer(initialPlayer);
    setPlayers([initialPlayer]);

    await peerService.joinRoom(code, profileWithId);
    const assignedPeerId = peerService.getLocalPlayerId();
    const connectedPlayer: Player = { ...initialPlayer, id: assignedPeerId };
    setLocalPlayer(connectedPlayer);
    setPlayers((prev) =>
      prev.length <= 1 ? [connectedPlayer] : prev
    );
  };

  const disconnect = () => {
    intentionalDisconnectRef.current = true;
    clearReconnectTimer();
    clearAllBotDowngradeTimers();
    if (handoffTimerRef.current) {
      clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = null;
    }
    const wasHost = peerService.getIsHost();
    const myId = peerService.getLocalPlayerId();
    if (wasHost) {
      broadcastHandoffIfHost(undefined, false, true);
    } else if (roomCodeRef.current && myId) {
      // Explicitly notify the host so leaving drops our seat from the room immediately
      peerService.sendToHost({
        type: 'LEAVE_ROOM',
        senderId: myId,
        timestamp: Date.now(),
        payload: { playerId: myId }
      });
    }
    setStatus('disconnected');
    setStatusMessage('');
    setRoomCode('');
    setIsHost(false);
    setLocalPlayer(null);
    setPlayers([]);
    setSpectrumState(null);
    setCipherState(null);
    setSketchState(null);
    setBiddingWarState(null);
    setCancelOutState(null);
    setPoisonPillState(null);
    // Allow LEAVE_ROOM / HOST_HANDOFF packet a brief moment to flush over WebRTC before closing
    setTimeout(() => {
      peerService.disconnect();
      setTimeout(() => {
        intentionalDisconnectRef.current = false;
      }, 250);
    }, 60);
  };

  const updateSettings = (newSettings: Partial<RoomSettings>) => {
    if (typeof newSettings.collectTraces === 'boolean') {
      setRoomCollectTraces(newSettings.collectTraces);
    }
    const updated = { ...roomSettings, ...newSettings };
    setRoomSettings(updated);
    if (isHost) {
      hostBroadcastRoomUpdate(players, updated, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'UPDATE_SETTINGS',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: newSettings
      });
    }
  };

  const updateLocalPlayer = (data: Partial<Player>) => {
    if (!localPlayer) return;
    const updated = { ...localPlayer, ...data };
    setLocalPlayer(updated);
    const updatedPlayers = players.map(p => (p.id === localPlayer.id ? updated : p));
    setPlayers(updatedPlayers);
    if (isHost) {
      hostBroadcastRoomUpdate(updatedPlayers, roomSettings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'JOIN_REQUEST',
        senderId: localPlayer.id,
        timestamp: Date.now(),
        payload: { player: updated }
      });
    }
  };

  const startActiveGame = () => {
    if (isHost) {
      startActiveGameOnHost();
    } else {
      peerService.sendToHost({
        type: 'START_GAME',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: {}
      });
    }
  };

  const returnToLobby = () => {
    if (isHost) {
      setSpectrumState(null);
      setCipherState(null);
      setSketchState(null);
      setBiddingWarState(null);
      setCancelOutState(null);
      setPoisonPillState(null);
      hostBroadcastRoomUpdate(players, roomSettings, null, null, null, null, null, null);
    } else {
      peerService.sendToHost({
        type: 'RETURN_TO_LOBBY',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: {}
      });
    }
  };

  const processBiddingWarActionOnHost = (action: BiddingWarAction) => {
    const cur = hostStateRef.current.biddingWar;
    if (!cur) return;
    const next = reduceBiddingWarAction(cur, action, hostStateRef.current.players);
    if (next === cur) return;
    setBiddingWarState(next);
    hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, null, null, next, null, null);
  };

  const processCancelOutActionOnHost = (action: CancelOutAction) => {
    const cur = hostStateRef.current.cancelOut;
    if (!cur) return;
    const next = reduceCancelOutAction(cur, action, hostStateRef.current.players);
    if (next === cur) return;
    setCancelOutState(next);
    hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, null, null, null, next, null);
  };

  const processPoisonPillActionOnHost = (action: PoisonPillAction) => {
    const cur = hostStateRef.current.poisonPill;
    if (!cur) return;
    const next = reducePoisonPillAction(cur, action, hostStateRef.current.players);
    if (next === cur) return;
    setPoisonPillState(next);
    hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, null, null, null, null, next);
  };

  const dispatchBiddingWarAction = (action: BiddingWarAction) => {
    if (isHost) processBiddingWarActionOnHost(action);
    else peerService.sendToHost({ type: 'BIDDING_WAR_ACTION', senderId: peerService.getLocalPlayerId(), timestamp: Date.now(), payload: action });
  };

  const dispatchCancelOutAction = (action: CancelOutAction) => {
    if (isHost) processCancelOutActionOnHost(action);
    else peerService.sendToHost({ type: 'CANCEL_OUT_ACTION', senderId: peerService.getLocalPlayerId(), timestamp: Date.now(), payload: action });
  };

  const dispatchPoisonPillAction = (action: PoisonPillAction) => {
    if (isHost) processPoisonPillActionOnHost(action);
    else peerService.sendToHost({ type: 'POISON_PILL_ACTION', senderId: peerService.getLocalPlayerId(), timestamp: Date.now(), payload: action });
  };

  const dispatchSpectrumAction = (action: SpectrumAction) => {
    if (isHost) {
      processSpectrumActionOnHost(action);
    } else {
      peerService.sendToHost({
        type: 'SPECTRUM_ACTION',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: action
      });
    }
  };

  const dispatchCipherAction = (action: CipherAction) => {
    const localId = peerService.getLocalPlayerId();
    const enriched: CipherAction =
      (action.type === 'SUBMIT_INTERCEPT_GUESS' || action.type === 'SUBMIT_DECRYPT_GUESS') && !action.voterId
        ? { ...action, voterId: localId }
        : action;
    if (isHost) {
      processCipherActionOnHost(enriched);
    } else {
      peerService.sendToHost({
        type: 'CIPHER_ACTION',
        senderId: localId,
        timestamp: Date.now(),
        payload: enriched
      });
    }
  };

  const sendCipherChat = (team: TeamId, kind: CipherChatKind, text: string) => {
    if (isHost) {
      handleCipherChatSendOnHost(peerService.getLocalPlayerId(), team, kind, text);
    } else {
      peerService.sendToHost({
        type: 'CIPHER_CHAT_SEND',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { team, kind, text }
      });
    }
  };

  const askCipherBots = (team: TeamId, kind: CipherChatKind) => {
    if (isHost) {
      handleCipherAskBotsOnHost(peerService.getLocalPlayerId(), team, kind);
    } else {
      peerService.sendToHost({
        type: 'CIPHER_ASK_BOTS',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: { team, kind }
      });
    }
  };

  const dispatchSketchAction = (action: SketchAction) => {
    if (isHost) {
      processSketchActionOnHost(action);
    } else {
      peerService.sendToHost({
        type: 'SKETCH_ACTION',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: action
      });
    }
  };

  return (
    <NetworkContext.Provider
      value={{
        status,
        statusMessage,
        roomCode,
        isHost,
        canControlLobby,
        localPlayer,
        players,
        roomSettings,
        spectrumState,
        cipherState,
        cipherChatMessages,
        cipherChatAsking,
        sendCipherChat,
        askCipherBots,
        sketchState,
        biddingWarState,
        cancelOutState,
        poisonPillState,
        geminiApiKey,
        setGeminiApiKey,
        geminiModel,
        setGeminiModel,
        geminiCreativeModel,
        setGeminiCreativeModel,
        geminiThinkingLevel,
        setGeminiThinkingLevel,
        addBot,
        removeBot,
        updateBot,
        restoreSavedStrategyBots,
        setPlayerTeam,
        setBotPersonality,
        passHostTo,
        kickPlayer,
        retryReconnect,
        createRoom,
        joinRoom,
        disconnect,
        updateSettings,
        updateLocalPlayer,
        startActiveGame,
        returnToLobby,
        dispatchSpectrumAction,
        dispatchCipherAction,
        dispatchSketchAction,
        dispatchBiddingWarAction,
        dispatchCancelOutAction,
        dispatchPoisonPillAction
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
};

export const useNetwork = () => {
  const context = useContext(NetworkContext);
  if (!context) {
    throw new Error('useNetwork must be used within a NetworkProvider');
  }
  return context;
};
