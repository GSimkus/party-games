import { describe, it, expect } from 'vitest';
import {
  ClueBankData,
  averageVectors,
  cosineSimilarity,
  cosineWithQuantized,
  diffToSpectrumRating,
  pickCipherClues,
  pickSpectrumClue,
  solveBest3of4Permutation
} from '../localBotMath';

function makeBank(entries: { phrase: string; vec: number[] }[]): ClueBankData {
  const dim = entries[0].vec.length;
  const scales = new Float32Array(entries.length);
  const vecs = new Int8Array(entries.length * dim);

  entries.forEach((e, idx) => {
    const maxAbs = Math.max(...e.vec.map(Math.abs), 1e-9);
    const scale = maxAbs / 127;
    scales[idx] = scale;
    for (let d = 0; d < dim; d++) {
      vecs[idx * dim + d] = Math.round(e.vec[d] / scale);
    }
  });

  return {
    phrases: entries.map(e => e.phrase),
    scales,
    vecs,
    dim
  };
}

describe('localBotMath', () => {
  it('computes cosine similarity accurately', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([1, 0, 0], [-1, 0, 0])).toBeCloseTo(-1, 5);
  });

  it('dequantizes per-vector scaled int8 vectors faithfully', () => {
    const bank = makeBank([{ phrase: 'Test', vec: [0.1, -0.05, 0.2, 0.0] }]);
    expect(cosineWithQuantized([0.1, -0.05, 0.2, 0.0], bank, 0)).toBeGreaterThan(0.999);
  });

  it('averages vectors elementwise', () => {
    const avg = averageVectors([
      [1, 2, 3],
      [3, 4, 5]
    ]);
    expect(Array.from(avg)).toEqual([2, 3, 4]);
  });

  it('maps similarity margin to calibrated 0..100 Spectrum rating', () => {
    expect(diffToSpectrumRating(0, 32)).toBe(50);
    expect(diffToSpectrumRating(0.1, 32)).toBeGreaterThan(90);
    expect(diffToSpectrumRating(-0.1, 32)).toBeLessThan(10);
  });

  it('solves exact best 3-of-4 distinct permutation for Cipher', () => {
    const sim = [
      [0.1, 0.2, 0.9, 0.3], // clue 0 -> slot 3
      [0.8, 0.1, 0.7, 0.2], // clue 1 -> slot 1 (slot 3 taken)
      [0.1, 0.2, 0.3, 0.95] // clue 2 -> slot 4
    ];
    const { perm } = solveBest3of4Permutation(sim);
    expect(perm).toEqual([3, 1, 4]);
  });

  it('picks a Spectrum clue closest to target while filtering pole words', () => {
    const bank = makeBank([
      { phrase: 'Scary Monster', vec: [1, 0, 0] }, // leaks "Scary" -> must be excluded
      { phrase: 'A Shark', vec: [0.95, 0.05, 0] },
      { phrase: 'Room Water', vec: [0.5, 0.5, 0] },
      { phrase: 'A Purring Kitten', vec: [0.05, 0.95, 0] }
    ]);

    const leftPick = pickSpectrumClue(10, 'Scary', 'Pleasant', [1, 0, 0], [0, 1, 0], bank, {
      topK: 1,
      rng: () => 0
    });
    expect(leftPick.clue).toBe('A Shark');

    const rightPick = pickSpectrumClue(90, 'Scary', 'Pleasant', [1, 0, 0], [0, 1, 0], bank, {
      topK: 1,
      rng: () => 0
    });
    expect(rightPick.clue).toBe('A Purring Kitten');
  });

  it('picks distinct Cipher clues maximizing target separation and filtering keywords', () => {
    const bank = makeBank([
      { phrase: 'Apple Pie', vec: [1, 0, 0, 0] },    // leaks keyword APPLE -> excluded
      { phrase: 'Orchard', vec: [0.95, 0.05, 0, 0] },
      { phrase: 'Sand Dune', vec: [0, 0.95, 0.05, 0] },
      { phrase: 'Twigs', vec: [0, 0.05, 0.95, 0] },
      { phrase: 'Pendulum', vec: [0, 0, 0.05, 0.95] }
    ]);

    const result = pickCipherClues(
      [3, 1, 4],
      { 1: 'APPLE', 2: 'DESERT', 3: 'NEST', 4: 'CLOCK' },
      {
        1: [1, 0, 0, 0],
        2: [0, 1, 0, 0],
        3: [0, 0, 1, 0],
        4: [0, 0, 0, 1]
      },
      bank,
      { topK: 1, rng: () => 0 }
    );

    expect(result.clues).toEqual(['Twigs', 'Orchard', 'Pendulum']);
  });
});
