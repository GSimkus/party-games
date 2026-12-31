import { describe, it, expect, vi, afterEach } from 'vitest';
import { botService } from '../botService';

describe('BotService & Chaos Bot Tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Chaos Bot', () => {
    it('generates a valid guess clamped between 0 and 100 with variance across rolls', () => {
      const distinctGuesses = new Set<number>();
      for (let i = 0; i < 50; i++) {
        const result = botService.generateChaosGuess();
        distinctGuesses.add(result.guess);
        expect(result.guess).toBeGreaterThanOrEqual(0);
        expect(result.guess).toBeLessThanOrEqual(100);
        expect(typeof result.reasoning).toBe('string');
        expect(result.reasoning.length).toBeGreaterThan(3);
      }
      // Over 50 rolls, there must be at least 10 distinct values generated
      expect(distinctGuesses.size).toBeGreaterThanOrEqual(10);
    });

    it('generates a fun random clue with an excuse/rationale', async () => {
      const clueResult = await botService.generateSpectrumClue(
        'chaos',
        { left: 'Cold', right: 'Hot' },
        75
      );
      expect(typeof clueResult.clue).toBe('string');
      expect(clueResult.clue.length).toBeGreaterThan(0);
      expect(typeof clueResult.reasoning).toBe('string');
      expect(clueResult.reasoning!.length).toBeGreaterThan(3);
    });
  });

  describe('Gemini Bot Fallback', () => {
    it('falls back to Chaos Bot if no API key is provided', async () => {
      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Plain', right: 'Fancy' },
        'Cupcake',
        '' // No API key
      );

      expect(result.guess).toBeGreaterThanOrEqual(0);
      expect(result.guess).toBeLessThanOrEqual(100);
      expect(typeof result.reasoning).toBe('string');
    });

    it('falls back to Chaos Bot if API key is invalid/unreachable', async () => {
      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Plain', right: 'Fancy' },
        'Cupcake',
        'invalid_key_for_testing',
        'gemini-3-flash-preview'
      );

      expect(result.guess).toBeGreaterThanOrEqual(0);
      expect(result.guess).toBeLessThanOrEqual(100);
      expect(typeof result.reasoning).toBe('string');
    });
  });

  describe('Gemini Response Parsing & 50-Locking Fix', () => {
    it('correctly parses standardized rating field', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ rating: 77, reasoning: 'Clearly warm' }) }]
              }
            }
          ]
        })
      } as any);

      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Cold', right: 'Hot' },
        'Coffee',
        'valid_key'
      );

      expect(result.guess).toBe(77);
      expect(result.reasoning).toBe('Clearly warm');
    });

    it('preserves genuine 0 rating and DOES NOT convert it to 50', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ rating: 0, reasoning: 'Absolute zero' }) }]
              }
            }
          ]
        })
      } as any);

      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Cold', right: 'Hot' },
        'Absolute Zero',
        'valid_key'
      );

      expect(result.guess).toBe(0);
      expect(result.reasoning).toBe('Absolute zero');
    });

    it('extracts number from string rating like "85%"', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify({ rating: '85%', reasoning: 'Very high' }) }]
              }
            }
          ]
        })
      } as any);

      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Cold', right: 'Hot' },
        'Boiling',
        'valid_key'
      );

      expect(result.guess).toBe(85);
    });

    it('strips markdown code fences from JSON output', async () => {
      const markdownJson = '```json\n{\n  "rating": 62,\n  "reasoning": "Slightly above center"\n}\n```';

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: markdownJson }]
              }
            }
          ]
        })
      } as any);

      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Cold', right: 'Hot' },
        'Warm bath',
        'valid_key'
      );

      expect(result.guess).toBe(62);
      expect(result.reasoning).toBe('Slightly above center');
    });

    it('filters out thinking parts from thinking models', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: 'Thinking: The user asks for coffee between cold and hot...' },
                  { text: '{"rating": 80, "reasoning": "Hot beverage"}' }
                ]
              }
            }
          ]
        })
      } as any);

      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Cold', right: 'Hot' },
        'Coffee',
        'valid_key'
      );

      expect(result.guess).toBe(80);
      expect(result.reasoning).toBe('Hot beverage');
    });

    it('passes systemPrompt in request payload', async () => {
      let capturedBody: any = null;

      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init: any) => {
        capturedBody = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: '{"rating": 90, "reasoning": "Arr matey, burning like cannon fire!"}' }]
                }
              }
            ]
          })
        } as any;
      });

      const result = await botService.generateSpectrumGuess(
        'gemini',
        { left: 'Cold', right: 'Hot' },
        'Molten Lava',
        'valid_key',
        'gemini-3-flash-preview',
        'You are a salty pirate.'
      );

      expect(result.guess).toBe(90);
      expect(capturedBody.systemInstruction).toEqual({
        parts: [{ text: 'You are a salty pirate.' }]
      });
    });

    it('generates a clue with the updated 2-5 words noun prompt rules and examples', async () => {
      let capturedBody: any = null;

      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init: any) => {
        capturedBody = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: '{"clue": "A Turkey Dinner", "reasoning": "A substantial holiday meal"}' }]
                }
              }
            ]
          })
        } as any;
      });

      const result = await botService.generateSpectrumClue(
        'gemini',
        { left: 'Snack', right: 'Meal' },
        90,
        'valid_key',
        'gemini-3.7-flash'
      );

      expect(result.clue).toBe('A Turkey Dinner');
      expect(result.reasoning).toBe('A substantial holiday meal');

      const promptText = capturedBody.contents[0].parts[0].text;
      expect(promptText).toContain('Do not use either pole word ("Snack" or "Meal"), or any synonyms, in your clue.');
      expect(promptText).toContain('The clue should be 2 to 5 words.');
      expect(promptText).toContain('Example 1: On a scale from "Scary" to "Pleasant", you are encouraged to offer "A Shark", or "A Purring Kitten"');
      expect(promptText).toContain('Example 2: On a scale from "Snack" to "Meal", you are encouraged to offer something like "A handful of loose pumpkin seeds", or "Roast turkey with mashed potatoes"');
    });

    it('falls back to chaos clue when Gemini clue generation fails', async () => {
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network error'));

      const result = await botService.generateSpectrumClue(
        'gemini',
        { left: 'Cold', right: 'Hot' },
        50,
        'valid_key'
      );

      expect(result.clue).toBeTruthy();
      expect(typeof result.clue).toBe('string');
      expect(result.reasoning).toBeTruthy();
    });
  });

  describe('Dynamic Gemini Model Querying', () => {
    it('returns empty array when API key is empty', async () => {
      const models = await botService.fetchAvailableGeminiModels('');
      expect(models).toEqual([]);
    });

    it('parses and filters models supporting generateContent from Gemini API', async () => {
      const mockApiResponse = {
        models: [
          {
            name: 'models/gemini-3-flash-preview',
            displayName: 'Gemini 3 Flash Preview',
            description: 'Next generation preview',
            supportedGenerationMethods: ['generateContent', 'countTokens']
          },
          {
            name: 'models/text-embedding-004',
            displayName: 'Text Embedding 004',
            supportedGenerationMethods: ['embedContent']
          },
          {
            name: 'models/gemini-2.5-pro',
            displayName: 'Gemini 2.5 Pro',
            description: 'Complex reasoning model',
            supportedGenerationMethods: ['generateContent']
          },
          {
            name: 'models/imagen-3.0',
            displayName: 'Imagen 3',
            supportedGenerationMethods: ['generateContent']
          }
        ]
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => mockApiResponse
      } as any);

      const models = await botService.fetchAvailableGeminiModels('test_key');

      expect(models).toHaveLength(2);
      expect(models[0]).toEqual({
        id: 'gemini-3-flash-preview',
        displayName: 'Gemini 3 Flash Preview',
        description: 'Next generation preview'
      });
      expect(models[1]).toEqual({
        id: 'gemini-2.5-pro',
        displayName: 'Gemini 2.5 Pro',
        description: 'Complex reasoning model'
      });
    });

    it('handles API error when querying models', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: async () => 'API_KEY_INVALID'
      } as any);

      await expect(botService.fetchAvailableGeminiModels('bad_key')).rejects.toThrow(
        'Models API error (400)'
      );
    });
  });

  describe('Cipher Bot Functions', () => {
    const mockKeywords = {
      1: 'Apple',
      2: 'Desert',
      3: 'Nest',
      4: 'Clock'
    };

    it('generates 3 clues for Cipher using Gemini Bot', async () => {
      let capturedBody: any = null;
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init: any) => {
        capturedBody = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: '{"clues": ["Bird House", "Tick Tock", "Sahara Dunes"], "reasoning": "Subtle nature and time clues"}' }]
                }
              }
            ]
          })
        } as any;
      });

      const result = await botService.generateCipherClues(
        'gemini',
        [3, 4, 2],
        mockKeywords,
        'valid_key',
        'gemini-3-flash-preview'
      );

      expect(result.clues).toEqual(['Bird House', 'Tick Tock', 'Sahara Dunes']);
      expect(result.reasoning).toBe('Subtle nature and time clues');

      const promptText = capturedBody.contents[0].parts[0].text;
      expect(promptText).toContain('Your secret 3-digit code is: 3 - 4 - 2');
      expect(promptText).toContain('Clue 1 corresponds to Keyword #3 ("Nest")');
      expect(promptText).toContain('Clue 2 corresponds to Keyword #4 ("Clock")');
      expect(promptText).toContain('Clue 3 corresponds to Keyword #2 ("Desert")');
    });

    it('falls back to 3 distinct chaotic words when Chaos Bot or network fails', async () => {
      const result = await botService.generateCipherClues(
        'chaos',
        [1, 2, 3],
        mockKeywords
      );

      expect(result.clues).toHaveLength(3);
      expect(typeof result.clues[0]).toBe('string');
      expect(typeof result.clues[1]).toBe('string');
      expect(typeof result.clues[2]).toBe('string');
      expect(result.clues[0]).not.toBe(result.clues[1]);
    });

    it('generates a 3-digit decrypt guess with Gemini Bot', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [{ text: '{"guess": [3, 4, 2], "reasoning": "Feather matches Nest, Hour matches Clock, Sand matches Desert"}' }]
              }
            }
          ]
        })
      } as any);

      const result = await botService.generateCipherDecryptGuess(
        'gemini',
        ['Feather', 'Hour', 'Sand'],
        mockKeywords,
        'valid_key'
      );

      expect(result.guess).toEqual([3, 4, 2]);
      expect(result.reasoning).toContain('Feather matches Nest');
    });

    it('generates a 3-digit intercept guess with Gemini Bot and formats clue history', async () => {
      let capturedBody: any = null;
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_url, init: any) => {
        capturedBody = JSON.parse(init.body);
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: '{"guess": [1, 3, 4], "reasoning": "Matched past clues"}' }]
                }
              }
            ]
          })
        } as any;
      });

      const result = await botService.generateCipherInterceptGuess(
        'gemini',
        ['Fruit', 'Branch', 'Alarm'],
        { 1: ['Red', 'Orchard'], 3: ['Twig'] },
        'valid_key'
      );

      expect(result.guess).toEqual([1, 3, 4]);
      const promptText = capturedBody.contents[0].parts[0].text;
      expect(promptText).toContain('Slot 1: Red, Orchard');
      expect(promptText).toContain('Slot 3: Twig');
    });

    it('Chaos Bot generates 3 distinct digits between 1 and 4 for guessing', async () => {
      const result = await botService.generateCipherDecryptGuess(
        'chaos',
        ['Alpha', 'Beta', 'Gamma'],
        mockKeywords
      );

      expect(result.guess).toHaveLength(3);
      result.guess.forEach(digit => {
        expect(digit).toBeGreaterThanOrEqual(1);
        expect(digit).toBeLessThanOrEqual(4);
      });
      const unique = new Set(result.guess);
      expect(unique.size).toBe(3);
    });
  });
});
