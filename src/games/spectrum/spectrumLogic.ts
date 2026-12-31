import { SpectrumGameState, SpectrumRoundScore } from '../../types/spectrum';
import { Player } from '../../types/network';
import { getRandomCard } from './spectrumDecks';

// Playtest-configurable tuning parameters
export const SPECTRUM_CONFIG = {
  ZONES: {
    BULLSEYE: { maxDiff: 2.5, guesserPoints: 30, clueGiverPoints: 20, label: 'Bullseye!' },
    INNER: { maxDiff: 7.5, guesserPoints: 20, clueGiverPoints: 15, label: 'Close' },
    MID: { maxDiff: 15.0, guesserPoints: 10, clueGiverPoints: 10, label: 'Near' },
    OUTER: { maxDiff: 25.0, guesserPoints: 5, clueGiverPoints: 5, label: 'Rim' },
    MISS: { maxDiff: 100.0, guesserPoints: 0, clueGiverPoints: 0, label: 'Miss' }
  },
  CONSENSUS: {
    MAX_BONUS: 70,       // Large bonus for player consensus
    MAX_MEAN_DIFF: 25.0, // If group mean is farther than 25 away from target, consensus bonus is strictly 0
    MAX_STD_DEV: 20.0    // Tightness threshold: stdDev above 20 yields 0 tightness bonus
  }
};

export function calculateMean(values: number[]): number {
  if (values.length === 0) return 50;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

export function calculateStdDev(values: number[], meanVal?: number): number {
  if (values.length <= 1) return 0;
  const mean = meanVal !== undefined ? meanVal : calculateMean(values);
  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length;
  return Math.round(Math.sqrt(variance) * 10) / 10;
}

// Proximity score for an individual guesser
export function calculateGuesserScore(
  guess: number,
  target: number
): {
  points: number;
  diff: number;
  zone: 'bullseye' | 'inner' | 'mid' | 'outer' | 'miss';
  label: string;
} {
  const diff = Math.abs(guess - target);
  const { BULLSEYE, INNER, MID, OUTER, MISS } = SPECTRUM_CONFIG.ZONES;

  if (diff <= BULLSEYE.maxDiff) {
    return { points: BULLSEYE.guesserPoints, diff, zone: 'bullseye', label: BULLSEYE.label };
  }
  if (diff <= INNER.maxDiff) {
    return { points: INNER.guesserPoints, diff, zone: 'inner', label: INNER.label };
  }
  if (diff <= MID.maxDiff) {
    return { points: MID.guesserPoints, diff, zone: 'mid', label: MID.label };
  }
  if (diff <= OUTER.maxDiff) {
    return { points: OUTER.guesserPoints, diff, zone: 'outer', label: OUTER.label };
  }
  return { points: MISS.guesserPoints, diff, zone: 'miss', label: MISS.label };
}

// Large consensus bonus calculated from group accuracy and tightness
// Strictly returns 0 if the group mean is wildly wrong (diff > 25)
export function calculateConsensusBonus(
  meanGuess: number,
  stdDev: number,
  target: number
): number {
  const meanDiff = Math.abs(meanGuess - target);
  const { MAX_BONUS, MAX_MEAN_DIFF, MAX_STD_DEV } = SPECTRUM_CONFIG.CONSENSUS;

  if (meanDiff > MAX_MEAN_DIFF) {
    return 0;
  }

  // Accuracy factor (1.0 at bullseye, drops linearly to 0 at MAX_MEAN_DIFF)
  const proximityFactor = Math.max(0, (MAX_MEAN_DIFF - meanDiff) / MAX_MEAN_DIFF);

  // Tightness factor (1.0 at stdDev = 0, drops linearly to 0 at MAX_STD_DEV)
  const tightnessFactor = Math.max(0, (MAX_STD_DEV - stdDev) / MAX_STD_DEV);

  return Math.round(MAX_BONUS * proximityFactor * tightnessFactor);
}

// Clue-giver score: small proximity score per player in range + large consensus score
export function calculateClueGiverScore(
  guesserGuesses: number[],
  meanGuess: number,
  stdDev: number,
  target: number
): {
  totalPoints: number;
  proximityPoints: number;
  consensusBonus: number;
} {
  let proximityPoints = 0;
  const { BULLSEYE, INNER, MID, OUTER } = SPECTRUM_CONFIG.ZONES;

  guesserGuesses.forEach((guess) => {
    const diff = Math.abs(guess - target);
    if (diff <= BULLSEYE.maxDiff) {
      proximityPoints += BULLSEYE.clueGiverPoints;
    } else if (diff <= INNER.maxDiff) {
      proximityPoints += INNER.clueGiverPoints;
    } else if (diff <= MID.maxDiff) {
      proximityPoints += MID.clueGiverPoints;
    } else if (diff <= OUTER.maxDiff) {
      proximityPoints += OUTER.clueGiverPoints;
    }
  });

  const consensusBonus = calculateConsensusBonus(meanGuess, stdDev, target);
  const totalPoints = proximityPoints + consensusBonus;

  return { totalPoints, proximityPoints, consensusBonus };
}

export function generateRandomTarget(): number {
  // Random integer between 5 and 95 so targets aren't pinned exclusively to the edges
  return Math.floor(Math.random() * 91) + 5;
}

export function initSpectrumGameState(players: Player[]): SpectrumGameState {
  const activePlayers = players.filter(
    (p) => p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot) && (p.connected || p.isBot)
  );
  const clueGiverId = activePlayers.length > 0 ? activePlayers[0].id : '';

  const initialScores: Record<string, number> = {};
  players.forEach((p) => {
    initialScores[p.id] = 0;
  });

  return {
    phase: 'WAITING_FOR_CLUE',
    roundNumber: 1,
    currentClueGiverId: clueGiverId,
    currentCard: getRandomCard(),
    secretTarget: generateRandomTarget(),
    clue: '',
    clueReasoning: undefined,
    guesses: {},
    scores: initialScores,
    roundHistory: [],
    redrawsUsed: 0
  };
}

export function evaluateRoundScores(state: SpectrumGameState): SpectrumRoundScore {
  const target = state.secretTarget;
  const guessEntries = Object.entries(state.guesses);
  const guessValues = guessEntries.map(([_, g]) => g.guess);

  const meanGuess = calculateMean(guessValues);
  const stdDev = calculateStdDev(guessValues, meanGuess);
  const consensusBonus = calculateConsensusBonus(meanGuess, stdDev, target);

  const guesserPoints: Record<string, number> = {};
  const guesserProximityPoints: Record<string, number> = {};
  const rawGuesses: Record<string, number> = {};
  const reasonings: Record<string, string> = {};

  guessEntries.forEach(([playerId, pGuess]) => {
    rawGuesses[playerId] = pGuess.guess;
    if (pGuess.reasoning) {
      reasonings[playerId] = pGuess.reasoning;
    }
    const scoreResult = calculateGuesserScore(pGuess.guess, target);
    guesserProximityPoints[playerId] = scoreResult.points;
    // Total guesser score = small proximity score + large consensus bonus
    guesserPoints[playerId] = scoreResult.points + consensusBonus;
  });

  const clueGiverResult = calculateClueGiverScore(guessValues, meanGuess, stdDev, target);

  return {
    target,
    clueGiverId: state.currentClueGiverId,
    clue: state.clue,
    clueReasoning: state.clueReasoning,
    card: state.currentCard || { id: '0', left: 'Left', right: 'Right' },
    guesses: rawGuesses,
    reasonings,
    meanGuess,
    stdDev,
    consensusBonus,
    clueGiverProximityPoints: clueGiverResult.proximityPoints,
    clueGiverPoints: clueGiverResult.totalPoints,
    guesserProximityPoints,
    guesserPoints
  };
}
