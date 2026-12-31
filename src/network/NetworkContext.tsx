import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { BotType, Player, PlayerProfile, RoomSettings, NetworkEnvelope, TeamId } from '../types/network';
import { SpectrumGameState, SpectrumAction } from '../types/spectrum';
import { CipherGameState, CipherAction, RoundTurn } from '../types/cipher';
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
import { botService } from '../services/botService';
import { localBotService } from '../services/localBotService';

interface NetworkContextValue {
  status: ConnectionStatus;
  statusMessage: string;
  roomCode: string;
  isHost: boolean;
  localPlayer: Player | null;
  players: Player[];
  roomSettings: RoomSettings;
  spectrumState: SpectrumGameState | null;
  cipherState: CipherGameState | null;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  geminiModel: string;
  setGeminiModel: (model: string) => void;
  addBot: (
    type: BotType,
    team?: TeamId,
    model?: string,
    systemPrompt?: string,
    name?: string
  ) => void;
  removeBot: (botId: string) => void;
  setPlayerTeam: (playerId: string, team: TeamId) => void;
  createRoom: (code: string, profile: PlayerProfile, settings?: Partial<RoomSettings>) => Promise<string>;
  joinRoom: (code: string, profile: PlayerProfile) => Promise<void>;
  disconnect: () => void;
  updateSettings: (newSettings: Partial<RoomSettings>) => void;
  updateLocalPlayer: (data: Partial<Player>) => void;
  startActiveGame: () => void;
  returnToLobby: () => void;
  dispatchSpectrumAction: (action: SpectrumAction) => void;
  dispatchCipherAction: (action: CipherAction) => void;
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
    pointsToWin: 10
  });

  const [geminiApiKey, setGeminiApiKeyState] = useState<string>(() => {
    return localStorage.getItem('bw_gemini_api_key') || '';
  });

  const setGeminiApiKey = (key: string) => {
    setGeminiApiKeyState(key);
    localStorage.setItem('bw_gemini_api_key', key);
  };

  const [geminiModel, setGeminiModelState] = useState<string>(() => {
    return localStorage.getItem('bw_gemini_model') || 'gemini-3-flash-preview';
  });

  const setGeminiModel = (model: string) => {
    setGeminiModelState(model);
    localStorage.setItem('bw_gemini_model', model);
  };

  const [spectrumState, setSpectrumState] = useState<SpectrumGameState | null>(null);
  const [cipherState, setCipherState] = useState<CipherGameState | null>(null);

  // Keep references for Host state processing
  const hostStateRef = useRef({
    players: [] as Player[],
    settings: roomSettings,
    spectrum: null as SpectrumGameState | null,
    cipher: null as CipherGameState | null,
    apiKey: geminiApiKey,
    model: geminiModel
  });

  useEffect(() => {
    hostStateRef.current = {
      players,
      settings: roomSettings,
      spectrum: spectrumState,
      cipher: cipherState,
      apiKey: geminiApiKey,
      model: geminiModel
    };
  }, [players, roomSettings, spectrumState, cipherState, geminiApiKey, geminiModel]);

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

  // Host broadcast helper
  const hostBroadcastRoomUpdate = useCallback((
    updatedPlayers: Player[],
    updatedSettings: RoomSettings,
    specState: SpectrumGameState | null,
    ciphState: CipherGameState | null
  ) => {
    peerService.broadcast({
      type: 'ROOM_UPDATE',
      senderId: peerService.getLocalPlayerId(),
      timestamp: Date.now(),
      payload: {
        players: updatedPlayers,
        settings: updatedSettings,
        spectrumState: specState,
        cipherState: ciphState
      }
    });
  }, []);

  // Bot Turn Coordinator on Host
  useEffect(() => {
    if (!isHost || !spectrumState) return;

    // 1. Bot as Clue-Giver
    if (spectrumState.phase === 'WAITING_FOR_CLUE' && spectrumState.currentCard) {
      const activeGiver = players.find(p => p.id === spectrumState.currentClueGiverId);
      if (activeGiver?.isBot) {
        const timer = setTimeout(async () => {
          const botModel = activeGiver.botModel || hostStateRef.current.model || 'gemini-3-flash-preview';
          const clueResult = await botService.generateSpectrumClue(
            activeGiver.botType || 'chaos',
            { left: spectrumState.currentCard!.left, right: spectrumState.currentCard!.right },
            spectrumState.secretTarget,
            hostStateRef.current.apiKey,
            botModel,
            activeGiver.systemPrompt
          );
          dispatchSpectrumAction({
            type: 'SUBMIT_CLUE',
            clue: clueResult.clue,
            reasoning: clueResult.reasoning
          });
        }, 1800);

        return () => clearTimeout(timer);
      }
    }

    // 2. Bots as Guessers
    if (spectrumState.phase === 'GUESSING' && spectrumState.currentCard && spectrumState.clue) {
      const botGuessers = players.filter(
        p => p.isBot && p.id !== spectrumState.currentClueGiverId && !spectrumState.guesses[p.id]?.lockedIn
      );

      botGuessers.forEach((bot, index) => {
        const timer = setTimeout(async () => {
          const botModel = bot.botModel || hostStateRef.current.model || 'gemini-3-flash-preview';
          const guessResult = await botService.generateSpectrumGuess(
            bot.botType || 'chaos',
            { left: spectrumState.currentCard!.left, right: spectrumState.currentCard!.right },
            spectrumState.clue,
            hostStateRef.current.apiKey,
            botModel,
            bot.systemPrompt
          );

          dispatchSpectrumAction({
            type: 'LOCK_IN_GUESS',
            playerId: bot.id,
            guess: guessResult.guess,
            reasoning: guessResult.reasoning
          });
        }, 1500 + index * 600);

        return () => clearTimeout(timer);
      });
    }
  }, [isHost, spectrumState?.phase, spectrumState?.currentClueGiverId, spectrumState?.clue]);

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

          const botModel = encryptor.botModel || hostStateRef.current.model || 'gemini-3-flash-preview';
          const teamState = currentTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
          const usedClues = Object.values(teamState.clueHistory).flat();
          const result = await botService.generateCipherClues(
            encryptor.botType || 'chaos',
            preCheck.currentTurn?.secretCode || currentTurn.secretCode,
            teamState.keywords,
            hostStateRef.current.apiKey,
            botModel,
            encryptor.systemPrompt,
            usedClues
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

      // Intercept Guess (Opposing Team)
      if (!currentTurn.interceptGuess) {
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

              const botModel = leadBot.botModel || hostStateRef.current.model || 'gemini-3-flash-preview';
              const targetTeamState = currentTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
              const result = await botService.generateCipherInterceptGuess(
                leadBot.botType || 'chaos',
                preCheck.currentTurn?.clues || currentTurn.clues,
                targetTeamState.clueHistory,
                hostStateRef.current.apiKey,
                botModel,
                leadBot.systemPrompt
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

              const botModel = leadBot.botModel || hostStateRef.current.model || 'gemini-3-flash-preview';
              const teamState = currentTeam === 'white' ? preCheck.whiteTeam : preCheck.blackTeam;
              const result = await botService.generateCipherDecryptGuess(
                leadBot.botType || 'chaos',
                preCheck.currentTurn?.clues || currentTurn.clues,
                teamState.keywords,
                hostStateRef.current.apiKey,
                botModel,
                leadBot.systemPrompt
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

  const handleIncomingEnvelope = (envelope: NetworkEnvelope) => {
    const { type, payload } = envelope;

    if (type === 'ROOM_UPDATE') {
      peerService.markRoomUpdateReceived();
      const data = payload as {
        players: Player[];
        settings: RoomSettings;
        spectrumState: SpectrumGameState | null;
        cipherState: CipherGameState | null;
      };
      setPlayers(data.players);
      setRoomSettings(data.settings);
      setSpectrumState(data.spectrumState);
      setCipherState(data.cipherState);
      return;
    }

    // Host-specific message handling
    if (peerService.getIsHost()) {
      if (type === 'PEER_CONNECTED') {
        hostBroadcastRoomUpdate(
          hostStateRef.current.players,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher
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
          hostStateRef.current.cipher
        );
      } else if (type === 'PLAYER_DISCONNECTED') {
        const { playerId } = payload as { playerId: string };
        const updated = hostStateRef.current.players.map(p =>
          p.id === playerId ? { ...p, connected: false } : p
        );
        setPlayers(updated);
        hostBroadcastRoomUpdate(
          updated,
          hostStateRef.current.settings,
          hostStateRef.current.spectrum,
          hostStateRef.current.cipher
        );
      } else if (type === 'SPECTRUM_ACTION') {
        processSpectrumActionOnHost(payload as SpectrumAction);
      } else if (type === 'CIPHER_ACTION') {
        processCipherActionOnHost(payload as CipherAction);
      }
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
          phase: 'INTERCEPTING',
          currentTurn: updatedTurn
        };
        setCipherState(next);
        hostBroadcastRoomUpdate(hostStateRef.current.players, hostStateRef.current.settings, null, next);
        break;
      }
      case 'SUBMIT_INTERCEPT_GUESS': {
        if (!current.currentTurn) return;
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
        if (updatedTurn.interceptGuess) {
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

  const addBot = (
    type: BotType,
    team: TeamId = 'white',
    model?: string,
    systemPrompt?: string,
    name?: string
  ) => {
    if (!isHost) return;
    const botId = `bot-${type}-${Date.now()}`;
    const botModel = model || hostStateRef.current.model || 'gemini-3-flash-preview';
    const cleanModelName = botModel.replace(/^models\//, '').replace(/^gemini-/, '');
    const defaultName =
      type === 'gemini'
        ? `Gemini (${cleanModelName})`
        : type === 'local'
        ? 'Local AI (bge-small)'
        : 'Rando (Chaos)';

    const newBot: Player = {
      id: botId,
      name: name?.trim() || defaultName,
      avatar: type === 'gemini' ? '🤖' : type === 'local' ? '🧠' : '🎲',
      color: type === 'gemini' ? '#2b5b6c' : type === 'local' ? '#3f7e7d' : '#c83e2b',
      role: 'player',
      team,
      isHost: false,
      connected: true,
      isBot: true,
      botType: type,
      botModel: type === 'gemini' ? botModel : type === 'local' ? 'bge-small' : undefined,
      systemPrompt: systemPrompt?.trim() || undefined
    };

    if (type === 'local') {
      // Lazy-load model and precomputed clue bank in the background on host only
      localBotService.ensureLoaded().catch(() => {
        // Fallback handled inside botService
      });
    }

    const updated = [...players, newBot];
    setPlayers(updated);
    hostBroadcastRoomUpdate(updated, roomSettings, spectrumState, cipherState);
  };

  const removeBot = (botId: string) => {
    if (!isHost) return;
    const updated = players.filter(p => p.id !== botId);
    setPlayers(updated);
    hostBroadcastRoomUpdate(updated, roomSettings, spectrumState, cipherState);
  };

  const setPlayerTeam = (playerId: string, team: TeamId) => {
    if (!isHost) return;
    const updated = players.map(p => (p.id === playerId ? { ...p, team } : p));
    setPlayers(updated);
    hostBroadcastRoomUpdate(updated, roomSettings, spectrumState, cipherState);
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
    peerService.disconnect();
    setStatus('disconnected');
    setStatusMessage('');
    setRoomCode('');
    setIsHost(false);
    setLocalPlayer(null);
    setPlayers([]);
    setSpectrumState(null);
    setCipherState(null);
  };

  const updateSettings = (newSettings: Partial<RoomSettings>) => {
    const updated = { ...roomSettings, ...newSettings };
    setRoomSettings(updated);
    if (isHost) {
      hostBroadcastRoomUpdate(players, updated, spectrumState, cipherState);
    }
  };

  const updateLocalPlayer = (data: Partial<Player>) => {
    if (!localPlayer) return;
    const updated = { ...localPlayer, ...data };
    setLocalPlayer(updated);
    const updatedPlayers = players.map(p => (p.id === localPlayer.id ? updated : p));
    setPlayers(updatedPlayers);
    if (isHost) {
      hostBroadcastRoomUpdate(updatedPlayers, roomSettings, spectrumState, cipherState);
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
    if (!isHost) return;
    if (roomSettings.gameId === 'spectrum') {
      const initial = initSpectrumGameState(players);
      setSpectrumState(initial);
      setCipherState(null);
      hostBroadcastRoomUpdate(players, roomSettings, initial, null);
    } else if (roomSettings.gameId === 'cipher') {
      const initial = initCipherGameState(players);
      setCipherState(initial);
      setSpectrumState(null);
      hostBroadcastRoomUpdate(players, roomSettings, null, initial);
    }
  };

  const returnToLobby = () => {
    if (!isHost) return;
    setSpectrumState(null);
    setCipherState(null);
    hostBroadcastRoomUpdate(players, roomSettings, null, null);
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

  return (
    <NetworkContext.Provider
      value={{
        status,
        statusMessage,
        roomCode,
        isHost,
        localPlayer,
        players,
        roomSettings,
        spectrumState,
        cipherState,
        geminiApiKey,
        setGeminiApiKey,
        geminiModel,
        setGeminiModel,
        addBot,
        removeBot,
        setPlayerTeam,
        createRoom,
        joinRoom,
        disconnect,
        updateSettings,
        updateLocalPlayer,
        startActiveGame,
        returnToLobby,
        dispatchSpectrumAction,
        dispatchCipherAction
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
