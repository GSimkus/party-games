import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { BotType, Player, PlayerProfile, RoomSettings, NetworkEnvelope, TeamId } from '../types/network';
import { SpectrumGameState, SpectrumAction } from '../types/spectrum';
import { CipherGameState, CipherAction, RoundTurn } from '../types/cipher';
import { SketchGameState, SketchAction } from '../types/sketch';
import { ConnectionStatus, peerService } from './peerService';
import {
  evaluateRoundScores,
  generateRandomTarget,
  initSpectrumGameState
} from '../games/spectrum/spectrumLogic';
import { getRandomCard } from '../games/spectrum/spectrumDecks';
import {
  evaluateTurnOutcome,
  initCipherGameState,
  getNextEncryptorId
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
import { DEFAULT_GEMINI_MODEL, botService } from '../services/botService';
import { ThinkingPreference } from '../services/geminiPresets';
import { localBotService } from '../services/localBotService';
import { sketchBotService } from '../services/sketchBotService';
import { APP_PROTOCOL } from '../config/brand';
import { downgradeOrphanedBots, getCanControlLobby, pickNextHostId } from './handoffLogic';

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
  sketchState: SketchGameState | null;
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
    thinkingLevel?: ThinkingPreference
  ) => void;
  removeBot: (botId: string) => void;
  setPlayerTeam: (playerId: string, team: TeamId) => void;
  passHostTo: (targetPlayerId: string) => void;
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
    sketchMode: 'scribblish_finale'
  });

  const [geminiApiKey, setGeminiApiKeyState] = useState<string>(() => {
    return localStorage.getItem(APP_PROTOCOL.storageKeys.geminiApiKey) || '';
  });

  const setGeminiApiKey = (key: string) => {
    setGeminiApiKeyState(key);
    localStorage.setItem(APP_PROTOCOL.storageKeys.geminiApiKey, key);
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

  const handoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentionalDisconnectRef = useRef<boolean>(false);
  const roomCodeRef = useRef<string>('');
  const localPlayerRef = useRef<Player | null>(null);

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
        broadcastHandoffIfHost();
        peerService.disconnect();
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, []);

  // Keep references for Host state processing
  const hostStateRef = useRef({
    players: [] as Player[],
    settings: roomSettings,
    spectrum: null as SpectrumGameState | null,
    cipher: null as CipherGameState | null,
    sketch: null as SketchGameState | null,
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
    skState: SketchGameState | null = null
  ) => {
    hostStateRef.current.players = updatedPlayers;
    hostStateRef.current.settings = updatedSettings;
    hostStateRef.current.spectrum = specState;
    hostStateRef.current.cipher = ciphState;
    hostStateRef.current.sketch = skState;

    peerService.broadcast({
      type: 'ROOM_UPDATE',
      senderId: peerService.getLocalPlayerId(),
      timestamp: Date.now(),
      payload: {
        players: updatedPlayers,
        settings: updatedSettings,
        spectrumState: specState,
        cipherState: ciphState,
        sketchState: skState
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
    if (spectrumState.phase === 'GUESSING' && spectrumState.currentCard && spectrumState.clue) {
      const botGuessers = players.filter(
        p => p.isBot && p.id !== spectrumState.currentClueGiverId && !spectrumState.guesses[p.id]?.lockedIn
      );

      const timers: ReturnType<typeof setTimeout>[] = [];
      botGuessers.forEach((bot, index) => {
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
        }, 1500 + index * 600);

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
  }, [isHost, spectrumState?.phase, spectrumState?.roundNumber, spectrumState?.currentClueGiverId, spectrumState?.clue]);

  // Cipher Bot Coordinator on Host
  useEffect(() => {
    if (!isHost || !cipherState || !cipherState.currentTurn) return;

    const { phase, currentTurn, activeTeamTurn, roundNumber } = cipherState;
    const currentRound = roundNumber;
    const currentTeam = activeTeamTurn;

    // 1. Bot as Encryptor
    if (phase === 'ENCRYPTING') {
      const encryptor = players.find(p => p.id === currentTurn.encryptorId);
      if (encryptor?.isBot) {
        const timer = setTimeout(async () => {
          // Check if game is still in the same round and phase before calling API
          const preCheck = hostStateRef.current.cipher;
          if (
            !preCheck ||
            preCheck.phase !== 'ENCRYPTING' ||
            preCheck.roundNumber !== currentRound ||
            preCheck.activeTeamTurn !== currentTeam
          ) {
            return;
          }

          const botModel =
            encryptor.botCreativeModel ||
            hostStateRef.current.creativeModel ||
            encryptor.botModel ||
            hostStateRef.current.model ||
            DEFAULT_GEMINI_MODEL;
          const thinking = encryptor.botThinkingLevel || hostStateRef.current.thinkingLevel;
          const teamState = currentTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
          const usedClues = Object.values(teamState.clueHistory).flat();
          const result = await botService.generateCipherClues(
            encryptor.botType || 'chaos',
            preCheck.currentTurn?.secretCode || currentTurn.secretCode,
            teamState.keywords,
            hostStateRef.current.apiKey,
            botModel,
            encryptor.systemPrompt,
            usedClues,
            thinking
          );

          // Verify game state hasn't moved on during the async API call
          const postCheck = hostStateRef.current.cipher;
          if (
            !postCheck ||
            postCheck.phase !== 'ENCRYPTING' ||
            postCheck.roundNumber !== currentRound ||
            postCheck.activeTeamTurn !== currentTeam
          ) {
            return;
          }

          if (result.clues && result.clues.length === 3 && result.clues.every(c => c && c.trim())) {
            dispatchCipherAction({
              type: 'SUBMIT_CLUES',
              clues: result.clues
            });
          }
        }, 1800);

        return () => clearTimeout(timer);
      }
    }

    // 2. Bots as Guessers (INTERCEPTING and DECRYPTING)
    if (phase === 'INTERCEPTING' || phase === 'DECRYPTING') {
      // Must have valid transmitted clues before guessing
      if (currentTurn.clues.some(c => !c || !c.trim())) {
        return;
      }

      // Intercept Guess (Opposing Team) — skipped in Round 1 (no clue history yet)
      if (currentRound > 1 && !currentTurn.interceptGuess) {
        const opposingTeam: TeamId = activeTeamTurn === 'white' ? 'black' : 'white';
        const opposingPlayers = players.filter(
          p => p.team === opposingTeam && (p.role === 'player' || p.isBot) && (p.connected || p.isBot)
        );
        const opposingHumans = opposingPlayers.filter(p => !p.isBot);

        // Human Absolute Override: only auto-submit if NO human players on opposing team
        if (opposingHumans.length === 0) {
          const botCandidates = opposingPlayers.filter(p => p.isBot);
          if (botCandidates.length > 0) {
            const leadBot =
              botCandidates.find(b => b.botType === 'gemini') ||
              botCandidates.find(b => b.botType === 'local') ||
              botCandidates[0];
            const timer = setTimeout(async () => {
              const preCheck = hostStateRef.current.cipher;
              if (
                !preCheck ||
                (preCheck.phase !== 'INTERCEPTING' && preCheck.phase !== 'DECRYPTING') ||
                preCheck.roundNumber !== currentRound ||
                preCheck.activeTeamTurn !== currentTeam ||
                preCheck.currentTurn?.interceptGuess !== undefined
              ) {
                return;
              }

              const botModel = leadBot.botModel || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
              const thinking = leadBot.botThinkingLevel || hostStateRef.current.thinkingLevel;
              const targetTeamState = currentTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
              const result = await botService.generateCipherInterceptGuess(
                leadBot.botType || 'chaos',
                preCheck.currentTurn?.clues || currentTurn.clues,
                targetTeamState.clueHistory,
                hostStateRef.current.apiKey,
                botModel,
                leadBot.systemPrompt,
                thinking
              );

              const postCheck = hostStateRef.current.cipher;
              if (
                !postCheck ||
                (postCheck.phase !== 'INTERCEPTING' && postCheck.phase !== 'DECRYPTING') ||
                postCheck.roundNumber !== currentRound ||
                postCheck.activeTeamTurn !== currentTeam ||
                postCheck.currentTurn?.interceptGuess !== undefined
              ) {
                return;
              }

              dispatchCipherAction({
                type: 'SUBMIT_INTERCEPT_GUESS',
                guess: result.guess
              });
            }, 2000);

            return () => clearTimeout(timer);
          }
        }
      }

      // Decrypt Guess (Active Team Teammates)
      if (!currentTurn.decryptGuess) {
        const activeGuessers = players.filter(
          p => p.team === activeTeamTurn && p.id !== currentTurn.encryptorId && (p.role === 'player' || p.isBot) && (p.connected || p.isBot)
        );
        const activeHumans = activeGuessers.filter(p => !p.isBot);

        // Human Absolute Override: only auto-submit if NO human teammates
        if (activeHumans.length === 0) {
          const botCandidates = activeGuessers.filter(p => p.isBot);
          if (botCandidates.length > 0) {
            const leadBot =
              botCandidates.find(b => b.botType === 'gemini') ||
              botCandidates.find(b => b.botType === 'local') ||
              botCandidates[0];
            const timer = setTimeout(async () => {
              const preCheck = hostStateRef.current.cipher;
              if (
                !preCheck ||
                (preCheck.phase !== 'INTERCEPTING' && preCheck.phase !== 'DECRYPTING') ||
                preCheck.roundNumber !== currentRound ||
                preCheck.activeTeamTurn !== currentTeam ||
                preCheck.currentTurn?.decryptGuess !== undefined
              ) {
                return;
              }

              const botModel = leadBot.botModel || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
              const thinking = leadBot.botThinkingLevel || hostStateRef.current.thinkingLevel;
              const teamState = currentTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
              const result = await botService.generateCipherDecryptGuess(
                leadBot.botType || 'chaos',
                preCheck.currentTurn?.clues || currentTurn.clues,
                teamState.keywords,
                hostStateRef.current.apiKey,
                botModel,
                leadBot.systemPrompt,
                thinking
              );

              const postCheck = hostStateRef.current.cipher;
              if (
                !postCheck ||
                (postCheck.phase !== 'INTERCEPTING' && postCheck.phase !== 'DECRYPTING') ||
                postCheck.roundNumber !== currentRound ||
                postCheck.activeTeamTurn !== currentTeam ||
                postCheck.currentTurn?.decryptGuess !== undefined
              ) {
                return;
              }

              dispatchCipherAction({
                type: 'SUBMIT_DECRYPT_GUESS',
                guess: result.guess
              });
            }, 2300);

            return () => clearTimeout(timer);
          }
        }
      }
    }
    // 30s auto-advance on ROUND_REVEAL so Cipher never hangs in TV-hosted / all-bot games
    if (phase === 'ROUND_REVEAL') {
      const timer = setTimeout(() => {
        const cur = hostStateRef.current.cipher;
        if (
          cur &&
          cur.phase === 'ROUND_REVEAL' &&
          cur.roundNumber === currentRound &&
          cur.activeTeamTurn === currentTeam
        ) {
          dispatchCipherAction({ type: 'NEXT_CIPHER_ROUND' });
        }
      }, 30000);
      return () => clearTimeout(timer);
    }
  }, [
    isHost,
    cipherState?.roundNumber,
    cipherState?.phase,
    cipherState?.activeTeamTurn,
    cipherState?.currentTurn?.encryptorId,
    cipherState?.currentTurn?.clues?.join('|'),
    cipherState?.currentTurn?.interceptGuess?.join('-'),
    cipherState?.currentTurn?.decryptGuess?.join('-'),
    players.map(p => `${p.id}:${p.team}:${p.isBot}`).join(',')
  ]);

  // Sketch Bot Coordinator on Host
  useEffect(() => {
    if (!isHost || !sketchState) return;
    const { phase, roundNumber, currentStepIndex, activeChainIndex } = sketchState;

    const timers: ReturnType<typeof setTimeout>[] = [];

    if (phase === 'STEP_ACTIVE') {
      const stepKind = getCurrentStepKind(sketchState);
      const botPlayers = players.filter((p) => p.isBot);

      botPlayers.forEach((bot, idx) => {
        const assigned = getAssignedChain(sketchState, bot.id);
        if (!assigned || sketchState.stepSubmitted[assigned.id]) return;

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
        }, 1200 + idx * 550);

        timers.push(timer);
      });
    } else if (phase === 'FINALE_BLUFF') {
      const chain = sketchState.chains[activeChainIndex];
      if (!chain) return;
      const expected = getExpectedBluffers(sketchState, chain);
      const botBluffers = players.filter(
        (p) => p.isBot && expected.includes(p.id) && chain.bluffs[p.id] === undefined
      );

      botBluffers.forEach((bot, idx) => {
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
        }, 1200 + idx * 550);

        timers.push(timer);
      });
    } else if (phase === 'FINALE_VOTE') {
      const chain = sketchState.chains[activeChainIndex];
      if (!chain) return;
      const expected = getExpectedVoters(sketchState, chain);
      const botVoters = players.filter(
        (p) => p.isBot && expected.includes(p.id) && chain.votes[p.id] === undefined
      );

      botVoters.forEach((bot, idx) => {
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
        }, 1100 + idx * 450);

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
    players.map((p) => `${p.id}:${p.isBot}`).join(',')
  ]);

  const handleIncomingEnvelope = (envelope: NetworkEnvelope) => {
    const { type, payload } = envelope;

    if (type === 'ROOM_UPDATE') {
      peerService.markRoomUpdateReceived();
    const data = payload as {
        players: Player[];
        settings: RoomSettings;
        spectrumState: SpectrumGameState | null;
        cipherState: CipherGameState | null;
        sketchState?: SketchGameState | null;
      };
      hostStateRef.current.players = data.players;
      hostStateRef.current.settings = data.settings;
      hostStateRef.current.spectrum = data.spectrumState;
      hostStateRef.current.cipher = data.cipherState;
      hostStateRef.current.sketch = data.sketchState || null;
      setPlayers(data.players);
      setRoomSettings(data.settings);
      setSpectrumState(data.spectrumState);
      setCipherState(data.cipherState);
      setSketchState(data.sketchState || null);
      return;
    }

    // Client: Instant host handoff or graceful disconnect failover
    if (!peerService.getIsHost() && type === 'HOST_HANDOFF') {
      const data = payload as {
        departingHostId: string;
        nextHostId: string | null;
        players: Player[];
        settings: RoomSettings;
        spectrumState: SpectrumGameState | null;
        cipherState: CipherGameState | null;
        sketchState: SketchGameState | null;
      };
      if (handoffTimerRef.current) {
        clearTimeout(handoffTimerRef.current);
        handoffTimerRef.current = null;
      }
      executeHostFailover(
        data.departingHostId,
        data.nextHostId,
        data.players,
        data.settings,
        data.spectrumState,
        data.cipherState,
        data.sketchState
      );
      return;
    }

    if (!peerService.getIsHost() && type === 'HOST_DISCONNECTED') {
      if (intentionalDisconnectRef.current || !roomCodeRef.current) return;
      if (handoffTimerRef.current) clearTimeout(handoffTimerRef.current);
      // 2.5s grace period to avoid flapping on brief Wi-Fi blips
      handoffTimerRef.current = setTimeout(() => {
        handoffTimerRef.current = null;
        const departingHost = hostStateRef.current.players.find((p) => p.isHost);
        const departingHostId = departingHost?.id || '';
        const elected = pickNextHostId(hostStateRef.current.players, departingHostId);
        executeHostFailover(
          departingHostId,
          elected,
          hostStateRef.current.players,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      }, 2500);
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
          hostStateRef.current.sketch
        );
      } else if (type === 'JOIN_REQUEST') {
        const { player } = payload as { player: Player };
        const currentPlayers = hostStateRef.current.players;
        const exists = currentPlayers.find(p => p.id === player.id);

        let updated: Player[];
        if (exists) {
          updated = currentPlayers.map(p => p.id === player.id ? { ...player, connected: true, isHost: false } : p);
        } else {
          updated = [...currentPlayers, { ...player, connected: true, isHost: false }];
        }

        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      } else if (type === 'PLAYER_DISCONNECTED') {
        const { playerId } = payload as { playerId: string };
        const marked = hostStateRef.current.players.map(p =>
          p.id === playerId ? { ...p, connected: false } : p
        );
        const updated = downgradeOrphanedBots(marked, playerId);
        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher,
          hostStateRef.current.sketch
        );
      } else if (type === 'SPECTRUM_ACTION') {
        processSpectrumActionOnHost(payload as SpectrumAction);
      } else if (type === 'CIPHER_ACTION') {
        processCipherActionOnHost(payload as CipherAction);
      } else if (type === 'SKETCH_ACTION') {
        processSketchActionOnHost(payload as SketchAction);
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
      } else if (type === 'UPDATE_SETTINGS') {
        if (isAuthorizedController(envelope.senderId)) {
          const updated = { ...hostStateRef.current.settings, ...(payload as Partial<RoomSettings>) };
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
          hostBroadcastRoomUpdate(
            hostStateRef.current.players,
            hostStateRef.current.settings,
            null,
            null,
            null
          );
        }
      }
    }
  };

  const startActiveGameOnHost = () => {
    const currentPlayers = hostStateRef.current.players;
    const currentSettings = hostStateRef.current.settings;
    if (currentSettings.gameId === 'spectrum') {
      const initial = initSpectrumGameState(currentPlayers);
      setSpectrumState(initial);
      setCipherState(null);
      setSketchState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, initial, null, null);
    } else if (currentSettings.gameId === 'cipher') {
      const initial = initCipherGameState(currentPlayers);
      setCipherState(initial);
      setSpectrumState(null);
      setSketchState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, null, initial, null);
    } else if (currentSettings.gameId === 'sketch') {
      const initial = initSketchGameState(
        currentPlayers,
        currentSettings.sketchMode || 'scribblish_finale'
      );
      setSketchState(initial);
      setSpectrumState(null);
      setCipherState(null);
      hostBroadcastRoomUpdate(currentPlayers, currentSettings, null, null, initial);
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

  // Host: Cipher State Machine
  const processCipherActionOnHost = (action: CipherAction) => {
    const current = hostStateRef.current.cipher;
    if (!current) return;

    switch (action.type) {
      case 'SUBMIT_CLUES': {
        if (!current.currentTurn) return;
        if (current.phase !== 'ENCRYPTING') return;
        if (!action.clues || action.clues.length !== 3 || action.clues.some(c => !c || !c.trim())) {
          return;
        }
        const cleanedClues: [string, string, string] = [
          action.clues[0].trim(),
          action.clues[1].trim(),
          action.clues[2].trim()
        ];
        const updatedTurn = { ...current.currentTurn, clues: cleanedClues };
        const next: CipherGameState = {
          ...current,
          phase: current.roundNumber === 1 ? 'DECRYPTING' : 'INTERCEPTING',
          currentTurn: updatedTurn
        };
        setCipherState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        break;
      }
      case 'SUBMIT_INTERCEPT_GUESS': {
        if (!current.currentTurn) return;
        if (current.roundNumber === 1) return; // No interceptions in Round 1
        if (current.phase !== 'INTERCEPTING' && current.phase !== 'DECRYPTING') return;
        if (current.currentTurn.clues.some(c => !c || !c.trim())) return;
        if (current.currentTurn.interceptGuess !== undefined) return;
        if (current.currentTurn.interceptSuccess !== undefined) return;

        const updatedTurn = { ...current.currentTurn, interceptGuess: action.guess };
        // Check if decrypt is also submitted
        if (updatedTurn.decryptGuess) {
          // Both submitted -> evaluate!
          const outcome = evaluateTurnOutcome(updatedTurn, current.whiteTeam, current.blackTeam);
          const evaluatedTurn: RoundTurn = {
            ...updatedTurn,
            interceptSuccess: outcome.interceptSuccess,
            decryptSuccess: outcome.decryptSuccess
          };
          const next: CipherGameState = {
            ...current,
            phase: outcome.winner ? 'GAME_OVER' : 'ROUND_REVEAL',
            whiteTeam: outcome.updatedWhite,
            blackTeam: outcome.updatedBlack,
            currentTurn: evaluatedTurn,
            history: [evaluatedTurn, ...current.history],
            winner: outcome.winner,
            winReason: outcome.winReason
          };
          setCipherState(next);
          hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        } else {
          const next: CipherGameState = {
            ...current,
            phase: 'DECRYPTING',
            currentTurn: updatedTurn
          };
          setCipherState(next);
          hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        }
        break;
      }
      case 'SUBMIT_DECRYPT_GUESS': {
        if (!current.currentTurn) return;
        if (current.phase !== 'INTERCEPTING' && current.phase !== 'DECRYPTING') return;
        if (current.currentTurn.clues.some(c => !c || !c.trim())) return;
        if (current.currentTurn.decryptGuess !== undefined) return;
        if (current.currentTurn.decryptSuccess !== undefined) return;

        const updatedTurn = { ...current.currentTurn, decryptGuess: action.guess };
        if (current.roundNumber === 1 || updatedTurn.interceptGuess) {
          // Round 1 skips intercept, or both teams submitted -> evaluate!
          const outcome = evaluateTurnOutcome(updatedTurn, current.whiteTeam, current.blackTeam);
          const evaluatedTurn: RoundTurn = {
            ...updatedTurn,
            interceptSuccess: outcome.interceptSuccess,
            decryptSuccess: outcome.decryptSuccess
          };
          const next: CipherGameState = {
            ...current,
            phase: outcome.winner ? 'GAME_OVER' : 'ROUND_REVEAL',
            whiteTeam: outcome.updatedWhite,
            blackTeam: outcome.updatedBlack,
            currentTurn: evaluatedTurn,
            history: [evaluatedTurn, ...current.history],
            winner: outcome.winner,
            winReason: outcome.winReason
          };
          setCipherState(next);
          hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        } else {
          const next: CipherGameState = {
            ...current,
            phase: 'INTERCEPTING',
            currentTurn: updatedTurn
          };
          setCipherState(next);
          hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        }
        break;
      }
      case 'UPDATE_OPPONENT_NOTE': {
        const teamKey = action.team === 'white' ? 'whiteTeam' : 'blackTeam';
        const next: CipherGameState = {
          ...current,
          [teamKey]: {
            ...current[teamKey],
            opponentNotes: {
              ...current[teamKey].opponentNotes,
              [action.slot]: action.note
            }
          }
        };
        setCipherState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        break;
      }
      case 'NEXT_CIPHER_ROUND': {
        // Toggle turn between White and Black
        const nextTeam = current.activeTeamTurn === 'white' ? 'black' : 'white';
        const nextRoundNumber = nextTeam === 'white' ? current.roundNumber + 1 : current.roundNumber;

        const nextTeamState = nextTeam === 'white' ? current.whiteTeam : current.blackTeam;
        const nextEncryptor = getNextEncryptorId(
          hostStateRef.current.players,
          nextTeam,
          nextTeamState.lastEncryptorId
        );

        const updatedNextTeamState = {
          ...nextTeamState,
          lastEncryptorId: nextEncryptor
        };

        const newTurn: RoundTurn = {
          team: nextTeam,
          encryptorId: nextEncryptor,
          secretCode: generateRandomCipherCode(),
          clues: ['', '', '']
        };

        const next: CipherGameState = {
          ...current,
          phase: 'ENCRYPTING',
          roundNumber: nextRoundNumber,
          activeTeamTurn: nextTeam,
          whiteTeam: nextTeam === 'white' ? updatedNextTeamState : current.whiteTeam,
          blackTeam: nextTeam === 'black' ? updatedNextTeamState : current.blackTeam,
          currentTurn: newTurn
        };
        setCipherState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        break;
      }
      case 'RESET_CIPHER': {
        const next = initCipherGameState(hostStateRef.current.players);
        setCipherState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        break;
      }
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

  const addBot = (
    type: BotType,
    team: TeamId = 'white',
    model?: string,
    systemPrompt?: string,
    name?: string,
    creativeModel?: string,
    thinkingLevel?: ThinkingPreference
  ) => {
    if (!canControlLobby) return;
    const ownerId = localPlayer?.id || peerService.getLocalPlayerId();
    const botId = `bot-${type}-${Date.now()}`;
    const botModel = model || hostStateRef.current.model || DEFAULT_GEMINI_MODEL;
    const cleanModelName = botModel.replace(/^models\//, '').replace(/^gemini-/, '');
    const defaultName =
      type === 'gemini'
        ? `Gemini (${cleanModelName})`
        : type === 'local'
        ? 'Local AI (bge-small)'
        : 'Guess Goblin (Chaos)';

    const newBot: Player = {
      id: botId,
      name: name?.trim() || defaultName,
      avatar: type === 'gemini' ? '🤖' : type === 'local' ? '🧠' : '🎲',
      color: type === 'gemini' ? '#2b5b6c' : type === 'local' ? '#3f7e7d' : '#c83e2b',
      role: 'player',
      team,
      isHost: false,
      connected: true,
      ready: true,
      isBot: true,
      botType: type,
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
      hostBroadcastRoomUpdate(updated, roomSettings, spectrumState, cipherState, sketchState);
    } else {
      peerService.sendToHost({
        type: 'ADD_BOT',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: newBot
      });
    }
  };

  const removeBot = (botId: string) => {
    if (!canControlLobby) return;
    if (isHost) {
      const updated = hostStateRef.current.players.filter(p => p.id !== botId);
      setPlayers(updated);
      hostBroadcastRoomUpdate(updated, roomSettings, spectrumState, cipherState, sketchState);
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

  const broadcastHandoffIfHost = (preferredHostId?: string) => {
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
        players: hostStateRef.current.players,
        settings: hostStateRef.current.settings,
        spectrumState: hostStateRef.current.spectrum,
        cipherState: hostStateRef.current.cipher,
        sketchState: hostStateRef.current.sketch
      }
    });
  };

  const executeHostFailover = async (
    departingHostId: string,
    electedHostId: string | null,
    snapshotPlayers: Player[],
    snapshotSettings: RoomSettings,
    snapshotSpectrum: SpectrumGameState | null,
    snapshotCipher: CipherGameState | null,
    snapshotSketch: SketchGameState | null
  ) => {
    const code = roomCodeRef.current;
    const myId = peerService.getLocalPlayerId();
    if (!code || !electedHostId) return;

    if (myId === electedHostId) {
      try {
        const newHostPeerId = await peerService.promoteToHost(code);
        const withoutOldHost = snapshotPlayers
          .filter((p) => p.id !== departingHostId)
          .map((p) => (p.id === myId ? { ...p, id: newHostPeerId, isHost: true, connected: true } : { ...p, isHost: false }));
        const safePlayers = downgradeOrphanedBots(withoutOldHost, departingHostId);
        const promotedSelf = safePlayers.find((p) => p.id === newHostPeerId) || null;

        setIsHost(true);
        if (promotedSelf) setLocalPlayer(promotedSelf);
        setPlayers(safePlayers);
        setRoomSettings(snapshotSettings);
        setSpectrumState(snapshotSpectrum);
        setCipherState(snapshotCipher);
        setSketchState(snapshotSketch);
        hostBroadcastRoomUpdate(safePlayers, snapshotSettings, snapshotSpectrum, snapshotCipher, snapshotSketch);
      } catch (err) {
        console.warn('Host promotion failed:', err);
      }
    } else if (localPlayerRef.current) {
      // Other surviving clients wait briefly for the new host to claim the room ID, then rejoin
      setStatusMessage('Reconnecting to new host...');
      setTimeout(() => {
        if (intentionalDisconnectRef.current || !localPlayerRef.current) return;
        const profile: PlayerProfile = {
          name: localPlayerRef.current.name,
          avatar: localPlayerRef.current.avatar,
          color: localPlayerRef.current.color,
          role: localPlayerRef.current.role,
          team: localPlayerRef.current.team,
          ready: localPlayerRef.current.ready
        };
        peerService.joinRoom(code, profile).catch(() => {});
      }, 1500);
    }
  };

  const passHostTo = (targetPlayerId: string) => {
    if (!isHost || !targetPlayerId || targetPlayerId === localPlayer?.id) return;
    broadcastHandoffIfHost(targetPlayerId);
    // Demote self to regular client and rejoin the newly promoted host
    const code = roomCodeRef.current;
    const me = localPlayerRef.current;
    if (!code || !me) return;
    intentionalDisconnectRef.current = true;
    peerService.disconnect();
    setIsHost(false);
    setTimeout(() => {
      intentionalDisconnectRef.current = false;
      peerService.joinRoom(code, {
        name: me.name,
        avatar: me.avatar,
        color: me.color,
        role: me.role,
        team: me.team,
        ready: me.ready
      }).catch(() => {});
    }, 1200);
  };

  const createRoom = async (
    code: string,
    profile: PlayerProfile,
    settings?: Partial<RoomSettings>
  ): Promise<string> => {
    const finalSettings = { ...roomSettings, ...settings };
    setRoomSettings(finalSettings);

    const fullHostPlayer: Player = {
      ...profile,
      id: '',
      connected: true,
      isHost: true
    };

    const hostPeerId = await peerService.createRoom(code, profile);
    fullHostPlayer.id = hostPeerId;

    setIsHost(true);
    setRoomCode(code.toUpperCase());
    setLocalPlayer(fullHostPlayer);
    setPlayers([fullHostPlayer]);

    return hostPeerId;
  };

  const joinRoom = async (code: string, profile: PlayerProfile): Promise<void> => {
    setIsHost(false);
    setRoomCode(code.toUpperCase());

    const initialPlayer: Player = {
      ...profile,
      id: '',
      connected: true,
      isHost: false
    };
    setLocalPlayer(initialPlayer);
    setPlayers([initialPlayer]);

    await peerService.joinRoom(code, profile);
    initialPlayer.id = peerService.getLocalPlayerId();
    setLocalPlayer(initialPlayer);
    setPlayers([initialPlayer]);
  };

  const disconnect = () => {
    intentionalDisconnectRef.current = true;
    if (handoffTimerRef.current) {
      clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = null;
    }
    if (peerService.getIsHost()) {
      broadcastHandoffIfHost();
    }
    peerService.disconnect();
    setStatus('disconnected');
    setStatusMessage('');
    setRoomCode('');
    setIsHost(false);
    setLocalPlayer(null);
    setPlayers([]);
    setSpectrumState(null);
    setCipherState(null);
    setSketchState(null);
    setTimeout(() => {
      intentionalDisconnectRef.current = false;
    }, 300);
  };

  const updateSettings = (newSettings: Partial<RoomSettings>) => {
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
      hostBroadcastRoomUpdate(players, roomSettings, null, null, null);
    } else {
      peerService.sendToHost({
        type: 'RETURN_TO_LOBBY',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: {}
      });
    }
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
    if (isHost) {
      processCipherActionOnHost(action);
    } else {
      peerService.sendToHost({
        type: 'CIPHER_ACTION',
        senderId: peerService.getLocalPlayerId(),
        timestamp: Date.now(),
        payload: action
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
        sketchState,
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
        setPlayerTeam,
        passHostTo,
        createRoom,
        joinRoom,
        disconnect,
        updateSettings,
        updateLocalPlayer,
        startActiveGame,
        returnToLobby,
        dispatchSpectrumAction,
        dispatchCipherAction,
        dispatchSketchAction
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
