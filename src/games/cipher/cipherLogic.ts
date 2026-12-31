import { CipherGameState, RoundTurn, TeamCipherState, TeamId } from '../../types/cipher';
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
  const teamPlayers = players.filter(
    p => p.team === team && (p.role === 'player' || p.isBot) && (p.connected || p.isBot)
  );

  if (teamPlayers.length === 0) {
    const fallback = players.filter(p => p.team === team);
    return fallback[0]?.id || (players[0]?.id ?? '');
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

export function initCipherGameState(players: Player[]): CipherGameState {
  const allKeywords = getRandomKeywords(8);
  const whiteKeywords = allKeywords.slice(0, 4);
  const blackKeywords = allKeywords.slice(4, 8);

  const whiteTeam = initTeamState(whiteKeywords);
  const blackTeam = initTeamState(blackKeywords);

  const initialEncryptor = getNextEncryptorId(players, 'white');
  whiteTeam.lastEncryptorId = initialEncryptor;

  const secretCode = generateRandomCipherCode();

  const currentTurn: RoundTurn = {
    team: 'white',
    encryptorId: initialEncryptor,
    secretCode,
    clues: ['', '', '']
  };

  return {
    phase: 'ENCRYPTING',
    roundNumber: 1,
    activeTeamTurn: 'white',
    whiteTeam,
    blackTeam,
    currentTurn,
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
