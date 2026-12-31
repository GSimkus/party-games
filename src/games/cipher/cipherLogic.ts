import { CipherAction, CipherConsensusMode, CipherGameState, RoundTurn, TeamCipherState, TeamId } from '../../types/cipher';
import { Player } from '../../types/network';
import { generateRandomCipherCode, getRandomKeywords } from './cipherWordList';

export function initTeamState(keywords: string[]): TeamCipherState {
  return {
    keywords: {
      1: keywords[0],
      2: keywords[1],
      3: keywords[2],
      4: keywords[3]
    },
    interceptionTokens: 0,
    miscommunicationTokens: 0,
    clueHistory: { 1: [], 2: [], 3: [], 4: [] },
    opponentNotes: { 1: '', 2: '', 3: '', 4: '' }
  };
}

export function getNextEncryptorId(
  players: Player[],
  team: TeamId,
  lastEncryptorId?: string
): string {
  const isPlayable = (p: Player) =>
    p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot);

  const teamPlayers = players.filter(
    p => p.team === team && isPlayable(p) && (p.connected || p.isBot)
  );

  if (teamPlayers.length === 0) {
    const teamFallback = players.filter(p => p.team === team && isPlayable(p));
    if (teamFallback.length > 0) return teamFallback[0].id;
    const anyPlayable = players.filter(p => isPlayable(p));
    return anyPlayable[0]?.id ?? '';
  }

  if (!lastEncryptorId) {
    return teamPlayers[0].id;
  }

  const lastIndex = teamPlayers.findIndex(p => p.id === lastEncryptorId);
  if (lastIndex === -1) {
    return teamPlayers[0].id;
  }

  const nextIndex = (lastIndex + 1) % teamPlayers.length;
  return teamPlayers[nextIndex].id;
}

export function getUnusedSlot(secretCode: [number, number, number]): 1 | 2 | 3 | 4 {
  const used = new Set(secretCode);
  for (const slot of [1, 2, 3, 4] as const) {
    if (!used.has(slot)) return slot;
  }
  return 4;
}

export function getEligibleVoters(
  players: Player[],
  votingTeam: TeamId,
  kind: 'decrypt' | 'intercept',
  encryptorId?: string
): Player[] {
  const pool = players.filter(
    p =>
      p.team === votingTeam &&
      p.role !== 'spectator_tv' &&
      (p.role === 'player' || p.isBot) &&
      (p.connected || p.isBot) &&
      (kind === 'intercept' || p.id !== encryptorId)
  );

  const humans = pool.filter(p => !p.isBot);
  if (humans.length > 0) return humans;

  // All-bot team: return a single lead bot so we don't explode RPM
  const bots = pool.filter(p => p.isBot);
  if (bots.length === 0) return [];
  const lead =
    bots.find(b => b.botType === 'gemini') ||
    bots.find(b => b.botType === 'local') ||
    bots[0];
  return [lead];
}

export function tallyVotes(
  votes: Record<string, [number, number, number]>,
  eligibleVoterIds: string[]
): {
  status: 'pending' | 'resolved' | 'tie';
  winner?: [number, number, number];
  tally: Array<{ code: [number, number, number]; key: string; count: number; voters: string[] }>;
} {
  const counts = new Map<string, { code: [number, number, number]; voters: string[] }>();
  for (const [voterId, code] of Object.entries(votes)) {
    const key = code.join('-');
    const existing = counts.get(key);
    if (existing) {
      existing.voters.push(voterId);
    } else {
      counts.set(key, { code, voters: [voterId] });
    }
  }

  const tally = Array.from(counts.entries())
    .map(([key, val]) => ({ key, code: val.code, count: val.voters.length, voters: val.voters }))
    .sort((a, b) => b.count - a.count);

  const requiredCount = Math.max(1, eligibleVoterIds.length);
  const castCount =
    eligibleVoterIds.length > 0
      ? eligibleVoterIds.filter(id => votes[id] !== undefined).length
      : Object.keys(votes).length;

  if (castCount < requiredCount) {
    return { status: 'pending', tally };
  }

  if (tally.length === 0) {
    return { status: 'pending', tally };
  }

  const topCount = tally[0].count;
  const leaders = tally.filter(t => t.count === topCount);
  if (leaders.length === 1) {
    return { status: 'resolved', winner: leaders[0].code, tally };
  }

  return { status: 'tie', tally };
}

export function checkCipherWinner(
  updatedWhite: TeamCipherState,
  updatedBlack: TeamCipherState
): { winner: TeamId | 'tie' | null; winReason?: string } {
  const whiteWin = updatedWhite.interceptionTokens >= 2;
  const blackWin = updatedBlack.interceptionTokens >= 2;
  const whiteLose = updatedWhite.miscommunicationTokens >= 2;
  const blackLose = updatedBlack.miscommunicationTokens >= 2;

  if (whiteWin && blackWin) {
    return {
      winner: 'tie',
      winReason: 'Both teams reached 2 Interception tokens simultaneously!'
    };
  }
  if (whiteWin || blackLose) {
    return {
      winner: 'white',
      winReason: whiteWin
        ? 'White Team reached 2 Interception tokens!'
        : 'Black Team suffered 2 Miscommunication tokens!'
    };
  }
  if (blackWin || whiteLose) {
    return {
      winner: 'black',
      winReason: blackWin
        ? 'Black Team reached 2 Interception tokens!'
        : 'White Team suffered 2 Miscommunication tokens!'
    };
  }
  return { winner: null };
}

export function evaluateInterceptOnly(
  turn: RoundTurn,
  whiteState: TeamCipherState,
  blackState: TeamCipherState
): {
  updatedWhite: TeamCipherState;
  updatedBlack: TeamCipherState;
  interceptSuccess: boolean;
  winner: TeamId | 'tie' | null;
  winReason?: string;
} {
  if (turn.interceptSuccess !== undefined) {
    return {
      updatedWhite: whiteState,
      updatedBlack: blackState,
      interceptSuccess: turn.interceptSuccess,
      winner: null
    };
  }

  const updatedWhite = { ...whiteState, clueHistory: { ...whiteState.clueHistory } };
  const updatedBlack = { ...blackState, clueHistory: { ...blackState.clueHistory } };
  const opposingTeamState = turn.team === 'white' ? updatedBlack : updatedWhite;

  let interceptSuccess = false;
  if (turn.interceptGuess) {
    interceptSuccess =
      turn.interceptGuess[0] === turn.secretCode[0] &&
      turn.interceptGuess[1] === turn.secretCode[1] &&
      turn.interceptGuess[2] === turn.secretCode[2];

    if (interceptSuccess) {
      opposingTeamState.interceptionTokens += 1;
    }
  }

  const { winner, winReason } = checkCipherWinner(updatedWhite, updatedBlack);
  return { updatedWhite, updatedBlack, interceptSuccess, winner, winReason };
}

export function evaluateDecryptOnly(
  turn: RoundTurn,
  whiteState: TeamCipherState,
  blackState: TeamCipherState
): {
  updatedWhite: TeamCipherState;
  updatedBlack: TeamCipherState;
  decryptSuccess: boolean;
  winner: TeamId | 'tie' | null;
  winReason?: string;
} {
  if (turn.decryptSuccess !== undefined) {
    return {
      updatedWhite: whiteState,
      updatedBlack: blackState,
      decryptSuccess: turn.decryptSuccess,
      winner: null
    };
  }

  const updatedWhite = { ...whiteState, clueHistory: { ...whiteState.clueHistory } };
  const updatedBlack = { ...blackState, clueHistory: { ...blackState.clueHistory } };
  const currentTeamState = turn.team === 'white' ? updatedWhite : updatedBlack;

  turn.secretCode.forEach((slot, idx) => {
    const clueText = turn.clues[idx]?.trim();
    if (clueText) {
      const existing = currentTeamState.clueHistory[slot] || [];
      if (!existing.includes(clueText)) {
        currentTeamState.clueHistory[slot] = [...existing, clueText];
      }
    }
  });

  let decryptSuccess = true;
  if (turn.decryptGuess) {
    decryptSuccess =
      turn.decryptGuess[0] === turn.secretCode[0] &&
      turn.decryptGuess[1] === turn.secretCode[1] &&
      turn.decryptGuess[2] === turn.secretCode[2];

    if (!decryptSuccess) {
      currentTeamState.miscommunicationTokens += 1;
    }
  }

  const { winner, winReason } = checkCipherWinner(updatedWhite, updatedBlack);
  return { updatedWhite, updatedBlack, decryptSuccess, winner, winReason };
}

export function getNextGuesserId(
  players: Player[],
  team: TeamId,
  excludeId?: string,
  lastGuesserId?: string
): string {
  const isPlayable = (p: Player) =>
    p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot) && (p.connected || p.isBot);

  const candidates = players.filter(p => p.team === team && isPlayable(p) && p.id !== excludeId);
  if (candidates.length === 0) {
    // Solo team fallback: same player or any playable player on team (never spectator_tv)
    const teamAny = players.filter(p => p.team === team && isPlayable(p));
    if (teamAny.length > 0) return teamAny[0].id;
    const anyPlayable = players.filter(p => isPlayable(p));
    return anyPlayable[0]?.id ?? '';
  }

  if (lastGuesserId) {
    const idx = candidates.findIndex(p => p.id === lastGuesserId);
    if (idx !== -1) {
      return candidates[(idx + 1) % candidates.length].id;
    }
  }

  // Prefer rotating right after excludeId so encryptor/guesser don't collide on 3+ player teams
  return candidates[0].id;
}

export function getActiveDesignatedGuesserId(
  players: Player[],
  votingTeam: TeamId,
  kind: 'decrypt' | 'intercept',
  turn: RoundTurn
): string {
  const assignedId = kind === 'decrypt' ? turn.decryptGuesserId : turn.interceptGuesserId;
  const assigned = assignedId ? players.find(p => p.id === assignedId) : undefined;
  const isStillEligible =
    assigned &&
    assigned.role !== 'spectator_tv' &&
    assigned.team === votingTeam &&
    (assigned.connected || assigned.isBot) &&
    (kind === 'intercept' || assigned.id !== turn.encryptorId);

  if (isStillEligible) return assigned.id;

  // Disconnect fallback: promote next connected human (or lead bot)
  const fallback = getEligibleVoters(players, votingTeam, kind, kind === 'decrypt' ? turn.encryptorId : undefined);
  return fallback[0]?.id || getNextGuesserId(players, votingTeam, kind === 'decrypt' ? turn.encryptorId : undefined);
}

export function initParallelRoundTurns(
  players: Player[],
  whiteState: TeamCipherState,
  blackState: TeamCipherState
): {
  updatedWhite: TeamCipherState;
  updatedBlack: TeamCipherState;
  parallelTurns: { white: RoundTurn; black: RoundTurn };
} {
  const whiteEncryptor = getNextEncryptorId(players, 'white', whiteState.lastEncryptorId);
  const blackEncryptor = getNextEncryptorId(players, 'black', blackState.lastEncryptorId);

  const whiteDecryptGuesser = getNextGuesserId(players, 'white', whiteEncryptor, whiteState.lastDecryptGuesserId);
  const blackDecryptGuesser = getNextGuesserId(players, 'black', blackEncryptor, blackState.lastDecryptGuesserId);

  const whiteInterceptGuesser = getNextGuesserId(players, 'white', undefined, whiteState.lastInterceptGuesserId);
  const blackInterceptGuesser = getNextGuesserId(players, 'black', undefined, blackState.lastInterceptGuesserId);

  return {
    updatedWhite: {
      ...whiteState,
      lastEncryptorId: whiteEncryptor,
      lastDecryptGuesserId: whiteDecryptGuesser,
      lastInterceptGuesserId: whiteInterceptGuesser
    },
    updatedBlack: {
      ...blackState,
      lastEncryptorId: blackEncryptor,
      lastDecryptGuesserId: blackDecryptGuesser,
      lastInterceptGuesserId: blackInterceptGuesser
    },
    parallelTurns: {
      white: {
        team: 'white',
        encryptorId: whiteEncryptor,
        decryptGuesserId: whiteDecryptGuesser,
        interceptGuesserId: blackInterceptGuesser, // Black guesses White's code
        secretCode: generateRandomCipherCode(),
        clues: ['', '', ''],
        cluesSubmitted: false
      },
      black: {
        team: 'black',
        encryptorId: blackEncryptor,
        decryptGuesserId: blackDecryptGuesser,
        interceptGuesserId: whiteInterceptGuesser, // White guesses Black's code
        secretCode: generateRandomCipherCode(),
        clues: ['', '', ''],
        cluesSubmitted: false
      }
    }
  };
}

export function initCipherGameState(
  players: Player[],
  consensusMode: CipherConsensusMode = 'rotating'
): CipherGameState {
  const allKeywords = getRandomKeywords(8);
  const whiteKeywords = allKeywords.slice(0, 4);
  const blackKeywords = allKeywords.slice(4, 8);

  const whiteTeam = initTeamState(whiteKeywords);
  const blackTeam = initTeamState(blackKeywords);

  const { updatedWhite, updatedBlack, parallelTurns } = initParallelRoundTurns(
    players,
    whiteTeam,
    blackTeam
  );

  return {
    phase: 'ENCRYPTING',
    roundNumber: 1,
    consensusMode,
    activeTeamTurn: 'white',
    whiteTeam: updatedWhite,
    blackTeam: updatedBlack,
    currentTurn: parallelTurns.white,
    parallelTurns,
    history: [],
    winner: null
  };
}

export function evaluateTurnOutcome(
  turn: RoundTurn,
  whiteState: TeamCipherState,
  blackState: TeamCipherState
): {
  updatedWhite: TeamCipherState;
  updatedBlack: TeamCipherState;
  interceptSuccess: boolean;
  decryptSuccess: boolean;
  winner: TeamId | 'tie' | null;
  winReason?: string;
} {
  // Idempotency: if this turn was already evaluated, do not re-increment tokens or re-append clues
  if (turn.interceptSuccess !== undefined && turn.decryptSuccess !== undefined) {
    return {
      updatedWhite: whiteState,
      updatedBlack: blackState,
      interceptSuccess: turn.interceptSuccess,
      decryptSuccess: turn.decryptSuccess,
      winner: null
    };
  }

  const activeTeam = turn.team;

  const updatedWhite = { ...whiteState, clueHistory: { ...whiteState.clueHistory } };
  const updatedBlack = { ...blackState, clueHistory: { ...blackState.clueHistory } };

  const currentTeamState = activeTeam === 'white' ? updatedWhite : updatedBlack;
  const opposingTeamState = activeTeam === 'white' ? updatedBlack : updatedWhite;

  // Add clues to history for the active team's slots (deduplicated per slot)
  turn.secretCode.forEach((slot, idx) => {
    const clueText = turn.clues[idx]?.trim();
    if (clueText) {
      const existing = currentTeamState.clueHistory[slot] || [];
      if (!existing.includes(clueText)) {
        currentTeamState.clueHistory[slot] = [...existing, clueText];
      }
    }
  });

  // Evaluate Interception (opposing team guessing code)
  let interceptSuccess = false;
  if (turn.interceptGuess) {
    interceptSuccess =
      turn.interceptGuess[0] === turn.secretCode[0] &&
      turn.interceptGuess[1] === turn.secretCode[1] &&
      turn.interceptGuess[2] === turn.secretCode[2];

    if (interceptSuccess) {
      opposingTeamState.interceptionTokens += 1;
    }
  }

  // Evaluate Decryption (teammates guessing code)
  let decryptSuccess = true;
  if (turn.decryptGuess) {
    decryptSuccess =
      turn.decryptGuess[0] === turn.secretCode[0] &&
      turn.decryptGuess[1] === turn.secretCode[1] &&
      turn.decryptGuess[2] === turn.secretCode[2];

    if (!decryptSuccess) {
      currentTeamState.miscommunicationTokens += 1;
    }
  }

  // Check Win/Loss conditions (2 tokens)
  let winner: TeamId | 'tie' | null = null;
  let winReason: string | undefined;

  const whiteWin = updatedWhite.interceptionTokens >= 2;
  const blackWin = updatedBlack.interceptionTokens >= 2;
  const whiteLose = updatedWhite.miscommunicationTokens >= 2;
  const blackLose = updatedBlack.miscommunicationTokens >= 2;

  if (whiteWin && blackWin) {
    winner = 'tie';
    winReason = 'Both teams reached 2 Interception tokens simultaneously!';
  } else if (whiteWin || blackLose) {
    winner = 'white';
    winReason = whiteWin
      ? 'White Team reached 2 Interception tokens!'
      : 'Black Team suffered 2 Miscommunication tokens!';
  } else if (blackWin || whiteLose) {
    winner = 'black';
    winReason = blackWin
      ? 'Black Team reached 2 Interception tokens!'
      : 'White Team suffered 2 Miscommunication tokens!';
  }

  return {
    updatedWhite,
    updatedBlack,
    interceptSuccess,
    decryptSuccess,
    winner,
    winReason
  };
}

/**
 * Pure state-machine reducer for Cipher.
 * Shared by NetworkContext (live host) and headless simulation tests.
 */
export function reduceCipherAction(
  current: CipherGameState,
  action: CipherAction,
  players: Player[]
): CipherGameState {
  switch (action.type) {
    case 'SUBMIT_CLUES': {
      if (!action.clues || action.clues.length !== 3 || action.clues.some(c => !c || !c.trim())) {
        return current;
      }
      const cleanedClues: [string, string, string] = [
        action.clues[0].trim(),
        action.clues[1].trim(),
        action.clues[2].trim()
      ];

      if (current.parallelTurns) {
        const targetTeam: TeamId = action.team || current.activeTeamTurn;
        const targetTurn = current.parallelTurns[targetTeam];
        if (targetTurn.cluesSubmitted) return current;
        const updatedTurn: RoundTurn = {
          ...targetTurn,
          clues: cleanedClues,
          cluesSubmitted: true
        };
        const nextParallel = {
          ...current.parallelTurns,
          [targetTeam]: updatedTurn
        };
        return {
          ...current,
          phase: current.roundNumber === 1 ? 'DECRYPTING' : 'INTERCEPTING',
          parallelTurns: nextParallel,
          currentTurn: updatedTurn
        };
      }

      if (!current.currentTurn || current.phase !== 'ENCRYPTING') return current;
      const updatedTurn: RoundTurn = {
        ...current.currentTurn,
        clues: cleanedClues,
        cluesSubmitted: true
      };
      return {
        ...current,
        phase: current.roundNumber === 1 ? 'DECRYPTING' : 'INTERCEPTING',
        currentTurn: updatedTurn
      };
    }

    case 'SUBMIT_INTERCEPT_GUESS': {
      if (current.roundNumber === 1) return current;
      if (current.phase === 'GAME_OVER' || current.phase === 'ROUND_REVEAL') return current;

      const targetTeam: TeamId = action.team || current.activeTeamTurn;
      const baseTurn = current.parallelTurns ? current.parallelTurns[targetTeam] : current.currentTurn;
      if (!baseTurn) return current;
      if (baseTurn.clues.some(c => !c || !c.trim())) return current;
      if (baseTurn.interceptGuess !== undefined || baseTurn.interceptSuccess !== undefined) return current;

      const opposingTeam: TeamId = targetTeam === 'white' ? 'black' : 'white';
      const eligibleIds = getEligibleVoters(players, opposingTeam, 'intercept').map(p => p.id);
      let resolvedGuess: [number, number, number] | undefined;
      let updatedTurn: RoundTurn = { ...baseTurn };

      const isVotingMode = current.consensusMode === 'voting';
      if (isVotingMode && action.voterId && eligibleIds.length > 1) {
        const votes = { ...(baseTurn.interceptVotes || {}), [action.voterId]: action.guess };
        const result = tallyVotes(votes, eligibleIds);
        if (result.status === 'pending') {
          updatedTurn = { ...baseTurn, interceptVotes: votes, interceptTie: false };
        } else if (result.status === 'tie') {
          updatedTurn = {
            ...baseTurn,
            interceptVotes: {},
            interceptTie: true,
            interceptTiedVotes: votes
          };
        } else {
          updatedTurn = {
            ...baseTurn,
            interceptVotes: votes,
            interceptTie: false,
            interceptTiedVotes: undefined
          };
          resolvedGuess = result.winner;
        }
      } else if (!isVotingMode && action.voterId) {
        const designatedId = getActiveDesignatedGuesserId(players, opposingTeam, 'intercept', baseTurn);
        if (designatedId && action.voterId !== designatedId) {
          return current; // Only the designated rotating guesser can submit in rotating mode
        }
        resolvedGuess = action.guess;
      } else {
        resolvedGuess = action.guess;
      }

      if (!resolvedGuess) {
        return current.parallelTurns
          ? {
              ...current,
              parallelTurns: { ...current.parallelTurns, [targetTeam]: updatedTurn },
              currentTurn: current.currentTurn?.team === targetTeam ? updatedTurn : current.currentTurn
            }
          : { ...current, currentTurn: updatedTurn };
      }

      updatedTurn = { ...updatedTurn, interceptGuess: resolvedGuess };
      const intOutcome = evaluateInterceptOnly(updatedTurn, current.whiteTeam, current.blackTeam);
      updatedTurn = { ...updatedTurn, interceptSuccess: intOutcome.interceptSuccess };

      if (current.parallelTurns) {
        const nextParallel = { ...current.parallelTurns, [targetTeam]: updatedTurn };
        if (intOutcome.winner) {
          const finishedTurns = [nextParallel.white, nextParallel.black];
          return {
            ...current,
            phase: 'GAME_OVER',
            whiteTeam: intOutcome.updatedWhite,
            blackTeam: intOutcome.updatedBlack,
            parallelTurns: nextParallel,
            currentTurn: updatedTurn,
            lastRevealTurns: finishedTurns,
            history: [...finishedTurns, ...current.history],
            winner: intOutcome.winner,
            winReason: intOutcome.winReason
          };
        }

        const bothDone =
          nextParallel.white.interceptSuccess !== undefined &&
          nextParallel.white.decryptSuccess !== undefined &&
          nextParallel.black.interceptSuccess !== undefined &&
          nextParallel.black.decryptSuccess !== undefined;

        return {
          ...current,
          phase: bothDone ? 'ROUND_REVEAL' : 'DECRYPTING',
          whiteTeam: intOutcome.updatedWhite,
          blackTeam: intOutcome.updatedBlack,
          parallelTurns: nextParallel,
          currentTurn: updatedTurn,
          lastRevealTurns: bothDone ? [nextParallel.white, nextParallel.black] : current.lastRevealTurns,
          history: bothDone ? [nextParallel.white, nextParallel.black, ...current.history] : current.history
        };
      }

      if (intOutcome.winner) {
        return {
          ...current,
          phase: 'GAME_OVER',
          whiteTeam: intOutcome.updatedWhite,
          blackTeam: intOutcome.updatedBlack,
          currentTurn: updatedTurn,
          history: [updatedTurn, ...current.history],
          winner: intOutcome.winner,
          winReason: intOutcome.winReason
        };
      }
      if (updatedTurn.decryptGuess) {
        const decOutcome = evaluateDecryptOnly(updatedTurn, intOutcome.updatedWhite, intOutcome.updatedBlack);
        const evaluatedTurn: RoundTurn = { ...updatedTurn, decryptSuccess: decOutcome.decryptSuccess };
        return {
          ...current,
          phase: decOutcome.winner ? 'GAME_OVER' : 'ROUND_REVEAL',
          whiteTeam: decOutcome.updatedWhite,
          blackTeam: decOutcome.updatedBlack,
          currentTurn: evaluatedTurn,
          history: [evaluatedTurn, ...current.history],
          winner: decOutcome.winner,
          winReason: decOutcome.winReason
        };
      }
      return {
        ...current,
        phase: 'DECRYPTING',
        whiteTeam: intOutcome.updatedWhite,
        blackTeam: intOutcome.updatedBlack,
        currentTurn: updatedTurn
      };
    }

    case 'SUBMIT_DECRYPT_GUESS': {
      if (current.phase === 'GAME_OVER' || current.phase === 'ROUND_REVEAL') return current;

      const targetTeam: TeamId = action.team || current.activeTeamTurn;
      const baseTurn = current.parallelTurns ? current.parallelTurns[targetTeam] : current.currentTurn;
      if (!baseTurn) return current;
      if (baseTurn.clues.some(c => !c || !c.trim())) return current;
      if (baseTurn.decryptGuess !== undefined || baseTurn.decryptSuccess !== undefined) return current;

      const eligibleIds = getEligibleVoters(
        players,
        targetTeam,
        'decrypt',
        baseTurn.encryptorId
      ).map(p => p.id);
      let resolvedGuess: [number, number, number] | undefined;
      let updatedTurn: RoundTurn = { ...baseTurn };

      const isVotingMode = current.consensusMode === 'voting';
      if (isVotingMode && action.voterId && eligibleIds.length > 1) {
        const votes = { ...(baseTurn.decryptVotes || {}), [action.voterId]: action.guess };
        const result = tallyVotes(votes, eligibleIds);
        if (result.status === 'pending') {
          updatedTurn = { ...baseTurn, decryptVotes: votes, decryptTie: false };
        } else if (result.status === 'tie') {
          updatedTurn = {
            ...baseTurn,
            decryptVotes: {},
            decryptTie: true,
            decryptTiedVotes: votes
          };
        } else {
          updatedTurn = {
            ...baseTurn,
            decryptVotes: votes,
            decryptTie: false,
            decryptTiedVotes: undefined
          };
          resolvedGuess = result.winner;
        }
      } else if (!isVotingMode && action.voterId) {
        const designatedId = getActiveDesignatedGuesserId(players, targetTeam, 'decrypt', baseTurn);
        if (designatedId && action.voterId !== designatedId) {
          return current; // Only the designated rotating guesser can submit in rotating mode
        }
        resolvedGuess = action.guess;
      } else {
        resolvedGuess = action.guess;
      }

      if (!resolvedGuess) {
        return current.parallelTurns
          ? {
              ...current,
              parallelTurns: { ...current.parallelTurns, [targetTeam]: updatedTurn },
              currentTurn: current.currentTurn?.team === targetTeam ? updatedTurn : current.currentTurn
            }
          : { ...current, currentTurn: updatedTurn };
      }

      updatedTurn = { ...updatedTurn, decryptGuess: resolvedGuess };

      if (current.parallelTurns) {
        const decOutcome = evaluateDecryptOnly(updatedTurn, current.whiteTeam, current.blackTeam);
        updatedTurn = { ...updatedTurn, decryptSuccess: decOutcome.decryptSuccess };
        const nextParallel = { ...current.parallelTurns, [targetTeam]: updatedTurn };

        if (decOutcome.winner) {
          const finishedTurns = [nextParallel.white, nextParallel.black];
          return {
            ...current,
            phase: 'GAME_OVER',
            whiteTeam: decOutcome.updatedWhite,
            blackTeam: decOutcome.updatedBlack,
            parallelTurns: nextParallel,
            currentTurn: updatedTurn,
            lastRevealTurns: finishedTurns,
            history: [...finishedTurns, ...current.history],
            winner: decOutcome.winner,
            winReason: decOutcome.winReason
          };
        }

        const interceptDone = (t: RoundTurn) => current.roundNumber === 1 || t.interceptSuccess !== undefined;
        const bothDone =
          interceptDone(nextParallel.white) &&
          nextParallel.white.decryptSuccess !== undefined &&
          interceptDone(nextParallel.black) &&
          nextParallel.black.decryptSuccess !== undefined;

        return {
          ...current,
          phase: bothDone ? 'ROUND_REVEAL' : current.phase,
          whiteTeam: decOutcome.updatedWhite,
          blackTeam: decOutcome.updatedBlack,
          parallelTurns: nextParallel,
          currentTurn: updatedTurn,
          lastRevealTurns: bothDone ? [nextParallel.white, nextParallel.black] : current.lastRevealTurns,
          history: bothDone ? [nextParallel.white, nextParallel.black, ...current.history] : current.history
        };
      }

      if (current.roundNumber === 1 || updatedTurn.interceptGuess) {
        const outcome = evaluateTurnOutcome(updatedTurn, current.whiteTeam, current.blackTeam);
        const evaluatedTurn: RoundTurn = {
          ...updatedTurn,
          interceptSuccess: outcome.interceptSuccess,
          decryptSuccess: outcome.decryptSuccess
        };
        return {
          ...current,
          phase: outcome.winner ? 'GAME_OVER' : 'ROUND_REVEAL',
          whiteTeam: outcome.updatedWhite,
          blackTeam: outcome.updatedBlack,
          currentTurn: evaluatedTurn,
          lastRevealTurns: [evaluatedTurn],
          history: [evaluatedTurn, ...current.history],
          winner: outcome.winner,
          winReason: outcome.winReason
        };
      }

      return {
        ...current,
        phase: 'INTERCEPTING',
        currentTurn: updatedTurn
      };
    }

    case 'UPDATE_OPPONENT_NOTE': {
      const teamKey = action.team === 'white' ? 'whiteTeam' : 'blackTeam';
      return {
        ...current,
        [teamKey]: {
          ...current[teamKey],
          opponentNotes: {
            ...current[teamKey].opponentNotes,
            [action.slot]: action.note
          }
        }
      };
    }

    case 'NEXT_CIPHER_ROUND': {
      const { updatedWhite, updatedBlack, parallelTurns } = initParallelRoundTurns(
        players,
        current.whiteTeam,
        current.blackTeam
      );
      return {
        ...current,
        phase: 'ENCRYPTING',
        roundNumber: current.roundNumber + 1,
        activeTeamTurn: 'white',
        whiteTeam: updatedWhite,
        blackTeam: updatedBlack,
        parallelTurns,
        currentTurn: parallelTurns.white,
        lastRevealTurns: undefined
      };
    }

    case 'RESET_CIPHER': {
      return initCipherGameState(players, current.consensusMode || 'rotating');
    }

    default:
      return current;
  }
}
