export type GeminiThinkingLevel = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
export type ThinkingPreference = 'auto' | GeminiThinkingLevel | 'OFF';
export type BotTaskKind = 'fast' | 'creative';

export interface GeminiPresetModel {
  id: string;
  displayName: string;
  tier: 'fast' | 'balanced' | 'heavy' | 'decision';
}

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export const GEMINI_MODEL_PRESETS: GeminiPresetModel[] = [
  { id: 'gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen (Default)', tier: 'balanced' },
  { id: 'gemini-decision-2', displayName: 'Gemini Decision 2 (Choice/Guessing Only)', tier: 'decision' },
  { id: 'gemini-4-helium', displayName: 'Gemini 4 Helium (Fast Next-Gen)', tier: 'fast' },
  { id: 'gemini-4-neon', displayName: 'Gemini 4 Neon (Heavy Reasoning)', tier: 'heavy' },
  { id: 'gemini-4-carbon', displayName: 'Gemini 4 Carbon (Heavy-Duty)', tier: 'heavy' },
  { id: 'gemini-4-argon', displayName: 'Gemini 4 Argon (Core Heavy)', tier: 'heavy' },
  { id: 'gemini-3.8-flash', displayName: 'Gemini 3.8 Flash (Fast & Efficient)', tier: 'fast' },
  { id: 'gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite (Budget)', tier: 'fast' }
];

export function isDecisionModel(model: string): boolean {
  const lower = model.toLowerCase();
  return lower.includes('decision') || lower.includes('choice');
}

const THINKING_ORDER: (GeminiThinkingLevel | 'OFF')[] = ['HIGH', 'MEDIUM', 'LOW', 'MINIMAL', 'OFF'];

export function isHeavyGeminiModel(model: string): boolean {
  const lower = model.toLowerCase();
  return (
    lower.includes('carbon') ||
    lower.includes('neon') ||
    lower.includes('argon') ||
    lower.includes('pro')
  );
}

/**
 * Heavy models default to LOW thinking to stay snappy in party play;
 * faster models get MEDIUM thinking for stronger clues/guesses.
 */
export function resolveInitialThinkingLevel(
  model: string,
  preference: ThinkingPreference = 'auto',
  taskKind: BotTaskKind = 'fast'
): GeminiThinkingLevel | 'OFF' {
  if (preference && preference !== 'auto') {
    return preference;
  }
  if (isHeavyGeminiModel(model)) {
    return taskKind === 'creative' ? 'LOW' : 'MINIMAL';
  }
  return taskKind === 'creative' ? 'MEDIUM' : 'LOW';
}

export function getNextLowerThinkingLevel(
  current: GeminiThinkingLevel | 'OFF'
): GeminiThinkingLevel | 'OFF' | null {
  const idx = THINKING_ORDER.indexOf(current);
  if (idx === -1 || idx >= THINKING_ORDER.length - 1) return null;
  return THINKING_ORDER[idx + 1];
}

export function getTimeoutMs(model: string, taskKind: BotTaskKind): number {
  // Human drawing & thinking turns take 30–60s, so give AI generous room before stepping down
  if (taskKind === 'creative') {
    return isHeavyGeminiModel(model) ? 30000 : 24000;
  }
  return isHeavyGeminiModel(model) ? 18000 : 14000;
}

export function buildThinkingConfig(
  level: GeminiThinkingLevel | 'OFF'
): { thinkingLevel: GeminiThinkingLevel } | undefined {
  if (level === 'OFF') return undefined;
  return { thinkingLevel: level };
}
