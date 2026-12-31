import { describe, it, expect } from 'vitest';
import {
  calculateMean,
  calculateStdDev,
  calculateGuesserScore,
  calculateConsensusBonus,
  calculateClueGiverScore,
  evaluateRoundScores
} from '../spectrumLogic';
import { SpectrumGameState } from '../../../types/spectrum';

describe('Spectrum Scoring & Math Logic', () => {
  describe('calculateMean', () => {
    it('calculates the exact arithmetic mean', () => {
      expect(calculateMean([10, 20, 30])).toBe(20);
      expect(calculateMean([35, 45])).toBe(40);
    });

    it('handles single item and empty arrays', () => {
      expect(calculateMean([72])).toBe(72);
      expect(calculateMean([])).toBe(50);
    });

    it('rounds to one decimal place', () => {
      expect(calculateMean([10, 20, 25])).toBe(18.3);
    });
  });

  describe('calculateStdDev', () => {
    it('returns 0 for single item or identical values', () => {
      expect(calculateStdDev([50])).toBe(0);
      expect(calculateStdDev([40, 40, 40])).toBe(0);
    });

    it('calculates standard deviation correctly for varied guesses', () => {
      // For [30, 50]: mean = 40, variance = (100 + 100) / 2 = 100, stdDev = 10
      expect(calculateStdDev([30, 50])).toBe(10);
    });
  });

  describe('calculateGuesserScore (Proximity)', () => {
    const target = 50;

    it('awards 30 points for a bullseye (diff <= 2.5)', () => {
      const result = calculateGuesserScore(51, target);
      expect(result.points).toBe(30);
      expect(result.zone).toBe('bullseye');
    });

    it('awards 20 points for inner zone (diff <= 7.5)', () => {
      const result = calculateGuesserScore(56, target);
      expect(result.points).toBe(20);
      expect(result.zone).toBe('inner');
    });

    it('awards 10 points for mid zone (diff <= 15)', () => {
      const result = calculateGuesserScore(62, target);
      expect(result.points).toBe(10);
      expect(result.zone).toBe('mid');
    });

    it('awards 5 points for outer rim (diff <= 25)', () => {
      const result = calculateGuesserScore(72, target);
      expect(result.points).toBe(5);
      expect(result.zone).toBe('outer');
    });

    it('awards 0 points for a complete miss (diff > 25)', () => {
      const result = calculateGuesserScore(80, target);
      expect(result.points).toBe(0);
      expect(result.zone).toBe('miss');
    });
  });

  describe('calculateConsensusBonus (Anti-Wildly-Wrong Gating)', () => {
    const target = 80;

    it('gives STRICTLY ZERO consensus bonus when all players are wildly wrong together', () => {
      // Target is 80, but players all guessed 20 with zero variance (stdDev = 0)
      const meanGuess = 20;
      const stdDev = 0;
      const bonus = calculateConsensusBonus(meanGuess, stdDev, target);
      expect(bonus).toBe(0);
    });

    it('awards large consensus bonus (up to 70 pts) when group is accurate and tight', () => {
      const meanGuess = 80; // Spot on
      const stdDev = 0.5; // High agreement
      const bonus = calculateConsensusBonus(meanGuess, stdDev, target);
      expect(bonus).toBeGreaterThanOrEqual(65);
    });

    it('scales down consensus bonus when group has high disagreement', () => {
      const meanGuess = 80; // Accurate on average
      const stdDev = 18; // High variance
      const bonus = calculateConsensusBonus(meanGuess, stdDev, target);
      expect(bonus).toBeLessThan(15);
    });

    it('returns 0 when stdDev exceeds 20', () => {
      const meanGuess = 80;
      const stdDev = 22;
      const bonus = calculateConsensusBonus(meanGuess, stdDev, target);
      expect(bonus).toBe(0);
    });
  });

  describe('calculateClueGiverScore', () => {
    const target = 50;

    it('gives 0 points when all players are wildly wrong (no proximity, no consensus)', () => {
      const guesses = [10, 10, 10]; // All at 10, target is 50
      const score = calculateClueGiverScore(guesses, 10, 0, target);
      expect(score.proximityPoints).toBe(0);
      expect(score.consensusBonus).toBe(0);
      expect(score.totalPoints).toBe(0);
    });

    it('rewards clue giver with sum of player proximity points + consensus bonus when accurate', () => {
      const guesses = [50, 51, 49]; // All in bullseye
      const score = calculateClueGiverScore(guesses, 50, 0.8, target);
      // 3 Bullseyes * 20 = 60 proximity pts
      expect(score.proximityPoints).toBe(60);
      // Large consensus bonus ~67 pts
      expect(score.consensusBonus).toBeGreaterThan(60);
      expect(score.totalPoints).toBeGreaterThan(120);
    });
  });

  describe('evaluateRoundScores', () => {
    it('aggregates proximity, consensus, and preserves clue reasoning', () => {
      const mockState: SpectrumGameState = {
        phase: 'GUESSING',
        roundNumber: 1,
        currentClueGiverId: 'player-1',
        currentCard: { id: '1', left: 'Plain', right: 'Fancy' },
        secretTarget: 50,
        clue: 'Pancake',
        clueReasoning: 'A pancake is a moderate everyday breakfast, neither plain oatmeal nor caviar.',
        guesses: {
          'player-2': { playerId: 'player-2', guess: 51, lockedIn: true },
          'player-3': { playerId: 'player-3', guess: 49, lockedIn: true }
        },
        scores: { 'player-1': 0, 'player-2': 0, 'player-3': 0 },
        roundHistory: [],
        redrawsUsed: 0
      };

      const result = evaluateRoundScores(mockState);
      expect(result.meanGuess).toBe(50);
      expect(result.stdDev).toBe(1);
      expect(result.clueReasoning).toBe(
        'A pancake is a moderate everyday breakfast, neither plain oatmeal nor caviar.'
      );
      // Both players in bullseye (30 prox) + consensus bonus (~67)
      expect(result.guesserPoints['player-2']).toBeGreaterThanOrEqual(95);
      expect(result.guesserPoints['player-3']).toBeGreaterThanOrEqual(95);
      expect(result.consensusBonus).toBeGreaterThan(60);
      expect(result.clueGiverPoints).toBeGreaterThan(100);
    });
  });
});
