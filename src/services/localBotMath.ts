import { TeamKeywords } from '../types/cipher';

export const EMBEDDING_DIM = 384;
export const SPECTRUM_CALIBRATION_K = 32;

export interface ClueBankData {
  phrases: string[];
  scales: Float32Array; // length = phrases.length
  vecs: Int8Array;      // length = phrases.length * EMBEDDING_DIM
  dim?: number;
}

export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function cosineWithQuantized(
  query: ArrayLike<number>,
  bank: ClueBankData,
  index: number
): number {
  const dim = bank.dim || EMBEDDING_DIM;
  const offset = index * dim;
  const scale = bank.scales[index];
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < dim; i++) {
    const bv = bank.vecs[offset + i] * scale;
    const qv = query[i];
    dot += qv * bv;
    normA += qv * qv;
    normB += bv * bv;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function averageVectors(vecs: ArrayLike<number>[]): Float32Array {
  if (vecs.length === 0) return new Float32Array(0);
  const dim = vecs[0].length;
  const out = new Float32Array(dim);
  for (const v of vecs) {
    for (let i = 0; i < dim; i++) {
      out[i] += v[i];
    }
  }
  const inv = 1 / vecs.length;
  for (let i = 0; i < dim; i++) {
    out[i] *= inv;
  }
  return out;
}

/**
 * Calibrated logistic mapping from cosine-similarity margin (simRight - simLeft)
 * onto the 0..100 Spectrum dial. k=32 achieved MAE 9.6 / 100% direction accuracy
 * on Xenova/bge-small-en-v1.5 with "Very <pole>" templating.
 */
export function diffToSpectrumRating(
  diff: number,
  k: number = SPECTRUM_CALIBRATION_K
): number {
  const clamped = Math.max(0, Math.min(100, Math.round(100 / (1 + Math.exp(-k * diff)))));
  return clamped;
}

/**
 * Exact solver over all 24 distinct 3-digit permutations from {1, 2, 3, 4}.
 * simMatrix[clueIdx][slotIdx] where clueIdx in 0..2 and slotIdx in 0..3.
 */
export function solveBest3of4Permutation(simMatrix: number[][]): {
  perm: [number, number, number];
  score: number;
} {
  let bestScore = -Infinity;
  let bestPerm: [number, number, number] = [1, 2, 3];

  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      if (b === a) continue;
      for (let c = 0; c < 4; c++) {
        if (c === a || c === b) continue;
        const score = simMatrix[0][a] + simMatrix[1][b] + simMatrix[2][c];
        if (score > bestScore) {
          bestScore = score;
          bestPerm = [a + 1, b + 1, c + 1];
        }
      }
    }
  }

  return { perm: bestPerm, score: bestScore };
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3);
}

function leaksAnyWord(phrase: string, forbiddenWords: string[]): boolean {
  const lower = phrase.toLowerCase();
  const phraseTokens = normalizeTokens(phrase);
  for (const word of forbiddenWords) {
    const clean = word.toLowerCase().trim();
    if (!clean || clean.length < 3) continue;
    if (lower.includes(clean)) return true;
    const stem = clean.length >= 5 ? clean.slice(0, 4) : clean;
    if (phraseTokens.some(t => t.includes(stem) || (t.length >= 4 && clean.includes(t)))) {
      return true;
    }
  }
  return false;
}

export function pickSpectrumClue(
  target: number,
  leftPole: string,
  rightPole: string,
  leftVec: ArrayLike<number>,
  rightVec: ArrayLike<number>,
  bank: ClueBankData,
  options?: {
    usedClues?: string[];
    topK?: number;
    k?: number;
    rng?: () => number;
  }
): { clue: string; estimatedRating: number; reasoning: string } {
  const forbidden = [...normalizeTokens(leftPole), ...normalizeTokens(rightPole)];
  const usedSet = new Set((options?.usedClues || []).map(c => c.toLowerCase().trim()));
  const k = options?.k ?? SPECTRUM_CALIBRATION_K;
  const topK = options?.topK ?? 6;
  const rng = options?.rng ?? Math.random;

  const scored: { clue: string; estimatedRating: number; err: number; rel: number }[] = [];

  for (let i = 0; i < bank.phrases.length; i++) {
    const phrase = bank.phrases[i];
    if (usedSet.has(phrase.toLowerCase().trim())) continue;
    if (leaksAnyWord(phrase, forbidden)) continue;

    const sL = cosineWithQuantized(leftVec, bank, i);
    const sR = cosineWithQuantized(rightVec, bank, i);
    const estimatedRating = diffToSpectrumRating(sR - sL, k);
    scored.push({
      clue: phrase,
      estimatedRating,
      err: Math.abs(estimatedRating - target),
      rel: Math.max(sL, sR)
    });
  }

  if (scored.length === 0) {
    return {
      clue: bank.phrases[0] || 'Mystery Object',
      estimatedRating: 50,
      reasoning: 'Fallback pick from local bank.'
    };
  }

  // Gate to phrases genuinely relevant to this axis before ranking by target proximity
  // (avoids unrelated neutral words landing near the target purely by chance).
  scored.sort((a, b) => b.rel - a.rel);
  const onAxisCount = Math.max(40, Math.floor(scored.length * 0.14));
  const onAxis = scored.slice(0, Math.min(onAxisCount, scored.length));

  onAxis.sort((a, b) => a.err - b.err);
  const pool = onAxis.slice(0, Math.min(topK, onAxis.length));
  const choice = pool[Math.floor(rng() * pool.length)];

  return {
    clue: choice.clue,
    estimatedRating: choice.estimatedRating,
    reasoning: `Local bge-small scored "${choice.clue}" at ${choice.estimatedRating}/100 between ${leftPole} and ${rightPole}.`
  };
}

/**
 * Minimax Cipher clue selection: picks 3 distinct phrases from the bank that
 * maximize similarity to their target keyword while minimizing similarity to
 * the other 3 team keywords (discouraging opponent interception).
 */
export function pickCipherClues(
  secretCode: [number, number, number],
  keywords: TeamKeywords,
  keywordVecs: Record<number, ArrayLike<number>>,
  bank: ClueBankData,
  options?: {
    usedClues?: string[];
    decoyPenalty?: number;
    topK?: number;
    rng?: () => number;
  }
): { clues: [string, string, string]; reasoning: string } {
  const decoyPenalty = options?.decoyPenalty ?? 0.55;
  const topK = options?.topK ?? 5;
  const rng = options?.rng ?? Math.random;
  const usedSet = new Set((options?.usedClues || []).map(c => c.toLowerCase().trim()));
  const allKwWords = [1, 2, 3, 4]
    .map(slot => keywords[slot] || '')
    .flatMap(normalizeTokens);

  const chosen: string[] = [];

  for (const targetSlot of secretCode) {
    const targetVec = keywordVecs[targetSlot];
    const otherSlots = [1, 2, 3, 4].filter(s => s !== targetSlot && keywordVecs[s]);

    if (!targetVec) {
      chosen.push('Signal');
      continue;
    }

    const candidates: { clue: string; score: number }[] = [];
    for (let i = 0; i < bank.phrases.length; i++) {
      const phrase = bank.phrases[i];
      const lower = phrase.toLowerCase().trim();
      if (usedSet.has(lower) || chosen.some(c => c.toLowerCase() === lower)) continue;
      if (leaksAnyWord(phrase, allKwWords)) continue;

      const simTarget = cosineWithQuantized(targetVec, bank, i);
      let maxOther = 0;
      for (const s of otherSlots) {
        const simOther = cosineWithQuantized(keywordVecs[s], bank, i);
        if (simOther > maxOther) maxOther = simOther;
      }

      candidates.push({
        clue: phrase,
        score: simTarget - decoyPenalty * maxOther
      });
    }

    if (candidates.length === 0) {
      chosen.push('Mystery');
      continue;
    }

    candidates.sort((a, b) => b.score - a.score);
    const pool = candidates.slice(0, Math.min(topK, candidates.length));
    const pick = pool[Math.floor(rng() * pool.length)];
    chosen.push(pick.clue);
  }

  return {
    clues: [chosen[0] || 'Alpha', chosen[1] || 'Beta', chosen[2] || 'Gamma'],
    reasoning: 'Picked via local bge-small vector contrast against all 4 team keywords.'
  };
}
