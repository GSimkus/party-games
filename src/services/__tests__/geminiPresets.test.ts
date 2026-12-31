import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  GEMINI_MODEL_PRESETS,
  getNextLowerThinkingLevel,
  isHeavyGeminiModel,
  resolveInitialThinkingLevel
} from '../geminiPresets';
import { botService } from '../botService';

describe('geminiPresets & adaptive thinking fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('includes gemini-4-helium alongside core Gemini 4 presets', () => {
    const ids = GEMINI_MODEL_PRESETS.map((m) => m.id);
    expect(ids).toContain('gemini-4-hydrogen');
    expect(ids).toContain('gemini-4-helium');
    expect(ids).toContain('gemini-3.8-flash');
  });

  it('assigns lower default thinking to heavy models and higher to fast models', () => {
    expect(isHeavyGeminiModel('gemini-4-carbon')).toBe(true);
    expect(isHeavyGeminiModel('gemini-4-neon')).toBe(true);
    expect(isHeavyGeminiModel('gemini-4-helium')).toBe(false);
    expect(isHeavyGeminiModel('gemini-3.8-flash')).toBe(false);

    expect(resolveInitialThinkingLevel('gemini-4-carbon', 'auto', 'fast')).toBe('MINIMAL');
    expect(resolveInitialThinkingLevel('gemini-4-carbon', 'auto', 'creative')).toBe('LOW');
    expect(resolveInitialThinkingLevel('gemini-4-helium', 'auto', 'fast')).toBe('LOW');
    expect(resolveInitialThinkingLevel('gemini-4-helium', 'auto', 'creative')).toBe('MEDIUM');
    expect(resolveInitialThinkingLevel('gemini-4-hydrogen', 'HIGH', 'fast')).toBe('HIGH');
  });

  it('steps down thinking levels in descending order', () => {
    expect(getNextLowerThinkingLevel('HIGH')).toBe('MEDIUM');
    expect(getNextLowerThinkingLevel('MEDIUM')).toBe('LOW');
    expect(getNextLowerThinkingLevel('LOW')).toBe('MINIMAL');
    expect(getNextLowerThinkingLevel('MINIMAL')).toBe('OFF');
    expect(getNextLowerThinkingLevel('OFF')).toBeNull();
  });

  it('retries with a lower thinkingLevel when a request times out', async () => {
    const bodies: any[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init: any) => {
      bodies.push(JSON.parse(init.body));
      if (bodies.length === 1) {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        throw err;
      }
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ rating: 64, reasoning: 'ok' }) }] } }]
        })
      } as any;
    });

    const result = await botService.callGeminiJson<{ rating: number }>(
      'test',
      'fake-key',
      'gemini-4-helium',
      undefined,
      { thinkingLevel: 'MEDIUM', taskKind: 'creative' }
    );

    expect(result.rating).toBe(64);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(bodies[0].generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'MEDIUM' });
    expect(bodies[1].generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
  });

  it('strips thinkingConfig and retries immediately if model rejects thinking with HTTP 400', async () => {
    const bodies: any[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init: any) => {
      bodies.push(JSON.parse(init.body));
      if (bodies.length === 1) {
        return {
          ok: false,
          status: 400,
          text: async () => 'thinkingConfig is not supported for this model'
        } as any;
      }
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ rating: 42 }) }] } }]
        })
      } as any;
    });

    const result = await botService.callGeminiJson<{ rating: number }>(
      'test',
      'fake-key',
      'custom-model-id',
      undefined,
      { thinkingLevel: 'LOW', taskKind: 'fast' }
    );

    expect(result.rating).toBe(42);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(bodies[0].generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });
    expect(bodies[1].generationConfig.thinkingConfig).toBeUndefined();
  });
});
