import {
  CancelOutAction,
  CancelOutGameState,
  CancelOutHintEntry
} from '../../types/cancelOut';
import { Player } from '../../types/network';

export const CANCEL_OUT_EASY_WORDS: string[] = [
  'PIZZA', 'GUITAR', 'BICYCLE', 'SNOWMAN', 'PENGUIN', 'POPCORN',
  'UMBRELLA', 'CANDLE', 'CAMPFIRE', 'PANCAKE', 'RAINBOW', 'BACKPACK',
  'DOLPHIN', 'SCISSORS', 'HAMMOCK', 'PUMPKIN', 'CUPCAKE', 'BLANKET',
  'ELEPHANT', 'SANDWICH', 'KANGAROO', 'NOTEBOOK', 'AIRPLANE', 'SAILBOAT',
  'VOLCANO', 'LIGHTHOUSE', 'CACTUS', 'TELESCOPE', 'BALLOON', 'ANCHOR',
  'SUNGLASSES', 'CHOCOLATE', 'STRAWBERRY', 'DRAGONFLY', 'FOOTBALL', 'SNOWFLAKE',
  'HEDGEHOG', 'MUSHROOM', 'PINEAPPLE', 'WATERFALL', 'WINDMILL', 'TREEHOUSE',
  'SKATEBOARD', 'HEADPHONES', 'FLASHLIGHT', 'BOOKSHELF', 'TEAPOT', 'MAGNET'
];

export const CANCEL_OUT_WORDS: string[] = [
  'LANTERN', 'VOLCANO', 'COMPASS', 'GLACIER', 'SUBMARINE', 'ORCHARD',
  'THUNDER', 'MOSAIC', 'CARAVAN', 'PENDULUM', 'ORIGAMI', 'LIGHTHOUSE',
  'MIRAGE', 'CATHEDRAL', 'TORPEDO', 'BAMBOO', 'CARNIVAL', 'HORIZON',
  'SAPPHIRE', 'LABYRINTH', 'FALCON', 'ESPRESSO', 'FOSSIL', 'TORNADO',
  'HARBOR', 'ANCHOR', 'NEBULA', 'PARACHUTE', 'PYRAMID', 'WHISPER',
  'CACTUS', 'MARATHON', 'SILHOUETTE', 'QUICKSAND', 'SYMPHONY', 'TREASURE',
  'MONSOON', 'CHAMELEON', 'TELESCOPE', 'BALLOON'
];

export const CANCEL_OUT_ALL_WORDS: string[] = Array.from(
  new Set([...CANCEL_OUT_EASY_WORDS, ...CANCEL_OUT_WORDS])
);

export function getCancelOutDeckWords(deck: 'easy' | 'standard' = 'easy'): string[] {
  return deck === 'standard' ? CANCEL_OUT_WORDS : CANCEL_OUT_EASY_WORDS;
}

const FALLBACK_HINTS = [
  'BRIGHT', 'HEAVY', 'ANCIENT', 'TINY', 'WARM', 'NOISY', 'QUIET',
  'SILVER', 'WOODEN', 'ROUND', 'FAST', 'WILD', 'NIGHT', 'SKY', 'OCEAN'
];

export function getPlayableCancelOutPlayers(players: Player[]): Player[] {
  return players.filter(
    (p) => p.role !== 'spectator_tv' && (p.role === 'player' || p.isBot) && (p.connected || p.isBot)
  );
}

export function normalizeHintToken(raw: string): string {
  const token = raw.trim().split(/\s+/)[0] || '';
  return token
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/(ing|ed|es|s)$/, (m) => (token.length > m.length + 2 ? '' : m));
}

function pickRandomWord(usedWords: string[], deck: 'easy' | 'standard' = 'easy'): string {
  const bank = getCancelOutDeckWords(deck);
  const used = new Set(usedWords.map((w) => w.toUpperCase()));
  const pool = bank.filter((w) => !used.has(w));
  const source = pool.length > 0 ? pool : bank;
  return source[Math.floor(Math.random() * source.length)];
}

export function initCancelOutState(
  players: Player[],
  totalRounds?: number,
  deck: 'easy' | 'standard' = 'easy'
): CancelOutGameState {
  const active = getPlayableCancelOutPlayers(players);
  const playerOrder = active.map((p) => p.id);
  const firstGuesser = playerOrder[0] || '';
  const targetWord = pickRandomWord([], deck);
  const rounds = totalRounds ?? Math.max(4, active.length * 2);

  return {
    phase: 'HINTING',
    roundNumber: 1,
    totalRounds: rounds,
    playerOrder,
    currentGuesserId: firstGuesser,
    targetWord,
    usedWords: [targetWord],
    submittedHints: {},
    evaluatedHints: [],
    guess: '',
    lastSuccess: null,
    score: 0,
    deck,
    history: []
  };
}

export function evaluateHints(
  submittedHints: Record<string, string>,
  targetWord: string,
  players: Player[]
): CancelOutHintEntry[] {
  const targetNorm = normalizeHintToken(targetWord);
  const rawEntries = Object.entries(submittedHints).map(([playerId, raw]) => {
    const p = players.find((pl) => pl.id === playerId);
    const cleaned = raw.trim().split(/\s+/)[0] || '';
    const norm = normalizeHintToken(cleaned);
    return {
      playerId,
      playerName: p?.name || 'Player',
      raw: cleaned,
      normalized: norm
    };
  });

  const freq: Record<string, number> = {};
  for (const e of rawEntries) {
    if (!e.normalized) continue;
    if (targetNorm && (e.normalized === targetNorm || e.normalized.includes(targetNorm))) continue;
    freq[e.normalized] = (freq[e.normalized] || 0) + 1;
  }

  return rawEntries.map((e) => {
    if (!e.normalized) {
      return { ...e, cancelled: true, cancelReason: 'empty' as const };
    }
    if (targetNorm && (e.normalized === targetNorm || e.normalized.includes(targetNorm))) {
      return { ...e, cancelled: true, cancelReason: 'contains_target' as const };
    }
    if ((freq[e.normalized] || 0) > 1) {
      return { ...e, cancelled: true, cancelReason: 'duplicate' as const };
    }
    return { ...e, cancelled: false };
  });
}

export function reduceCancelOutAction(
  current: CancelOutGameState,
  action: CancelOutAction,
  players: Player[]
): CancelOutGameState {
  switch (action.type) {
    case 'SUBMIT_HINT': {
      if (current.phase !== 'HINTING') return current;
      if (action.playerId === current.currentGuesserId) return current;
      if (!current.playerOrder.includes(action.playerId)) return current;
      if (current.submittedHints[action.playerId] !== undefined) return current;

      const oneWord = action.hint.trim().split(/\s+/)[0] || '';
      if (!oneWord) return current;

      const nextHints = { ...current.submittedHints, [action.playerId]: oneWord };
      const hintGivers = current.playerOrder.filter((id) => id !== current.currentGuesserId);
      const allSubmitted = hintGivers.every((id) => nextHints[id] !== undefined);

      if (!allSubmitted) {
        return { ...current, submittedHints: nextHints };
      }

      const evaluatedHints = evaluateHints(nextHints, current.targetWord, players);
      return {
        ...current,
        phase: 'CANCEL_REVEAL',
        submittedHints: nextHints,
        evaluatedHints
      };
    }

    case 'START_GUESSING': {
      if (current.phase !== 'CANCEL_REVEAL') return current;
      return { ...current, phase: 'GUESSING' };
    }

    case 'SUBMIT_GUESS': {
      if (current.phase !== 'GUESSING') return current;
      if (action.playerId !== current.currentGuesserId) return current;
      const cleanedGuess = action.guess.trim();
      if (!cleanedGuess) return current;

      const success =
        normalizeHintToken(cleanedGuess) === normalizeHintToken(current.targetWord);

      const roundResult = {
        roundNumber: current.roundNumber,
        guesserId: current.currentGuesserId,
        targetWord: current.targetWord,
        hints: current.evaluatedHints,
        guess: cleanedGuess,
        success
      };

      return {
        ...current,
        phase: 'ROUND_REVEAL',
        guess: cleanedGuess,
        lastSuccess: success,
        score: current.score + (success ? 1 : 0),
        history: [roundResult, ...current.history]
      };
    }

    case 'NEXT_ROUND': {
      if (current.phase !== 'ROUND_REVEAL') return current;
      if (current.roundNumber >= current.totalRounds) {
        return { ...current, phase: 'GAME_OVER' };
      }

      const idx = current.playerOrder.indexOf(current.currentGuesserId);
      const nextGuesserId =
        current.playerOrder[(idx + 1) % Math.max(1, current.playerOrder.length)] || '';
      const nextWord = pickRandomWord(current.usedWords, current.deck || 'easy');

      return {
        ...current,
        phase: 'HINTING',
        roundNumber: current.roundNumber + 1,
        currentGuesserId: nextGuesserId,
        targetWord: nextWord,
        usedWords: [...current.usedWords, nextWord],
        submittedHints: {},
        evaluatedHints: [],
        guess: '',
        lastSuccess: null
      };
    }

    case 'RESET_CANCEL_OUT': {
      return initCancelOutState(players, current.totalRounds, current.deck || 'easy');
    }

    default:
      return current;
  }
}

export function pickChaosCancelOutHint(targetWord: string): string {
  const targetNorm = normalizeHintToken(targetWord);
  const safe = FALLBACK_HINTS.filter((h) => normalizeHintToken(h) !== targetNorm);
  return safe[Math.floor(Math.random() * safe.length)] || 'THING';
}
