import { BotType } from '../types/network';
import { TeamKeywords } from '../types/cipher';
import { formatDecisionsRationale } from '../games/cipher/cipherChat';
import { CANCEL_OUT_WORDS, pickChaosCancelOutHint } from '../games/cancelOut/cancelOutLogic';
import { localBotService } from './localBotService';
import {
  BotTaskKind,
  DEFAULT_GEMINI_MODEL,
  ThinkingPreference,
  buildThinkingConfig,
  getNextLowerThinkingLevel,
  getTimeoutMs,
  isDecisionModel,
  resolveInitialThinkingLevel
} from './geminiPresets';

export { DEFAULT_GEMINI_MODEL };

export interface GeminiCallOptions {
  thinkingLevel?: ThinkingPreference;
  taskKind?: BotTaskKind;
}

const CHAOS_EXCUSES = [
  'I threw a virtual dart at the screen.',
  'I closed my eyes, spun around three times, and clicked.',
  'Pure vibes.',
  'My thermal sensors tingling told me this was the spot.',
  'I consulted the ancient tea leaves of my circuit board.',
  'Calculated via quantum coin flip.',
  'Honestly, it just felt right.',
  'I channeled my inner Guess Goblin.',
  '42 was taken, so I picked this.',
  'I asked a magic 8-ball and it said "Outlook hazy".',
  'A butterfly flapped its wings in Brazil and nudged my cursor.',
  'I trusted my silicon gut instinct.',
  'My neural net hallucinated this exact coordinate.',
  'It came to me in a reboot dream.',
  'Statistically, any point has a non-zero probability of greatness.',
  'I let gravity decide.',
  'No thoughts, head empty, dial turned.'
];

const CHAOS_CLUES = [
  'Potato', 'Toaster', 'Chaos', 'Pineapple', 'Unicorn', 'Spatula', 'Disco', 'Bubblewrap',
  'Lasagna', 'Penguin', 'Waffle', 'Kazoo', 'Slinky', 'Marshmallow', 'Boba', 'Llama'
];

const CHAOS_CLUE_EXCUSES = [
  'I closed my eyes and pointed blindly at a dictionary.',
  'The spirits whispered this word into my cooling fan.',
  'Maximum entropy clue generation activated.',
  'It popped into my RAM during a reboot cycle.',
  'It sounded deeply philosophical at the time.',
  'Calculated via quantum dice roll.',
  'I flipped a virtual pancake and read the burn marks.',
  'Honestly, it just felt right.'
];

export interface BotGuessResult {
  guess: number;
  reasoning: string;
}

export interface BotClueResult {
  clue: string;
  reasoning?: string;
}

export interface GeminiModelInfo {
  id: string;
  displayName: string;
  description?: string;
}

export class BotService {
  // Query available models from the Gemini API
  public async fetchAvailableGeminiModels(apiKey: string): Promise<GeminiModelInfo[]> {
    if (!apiKey?.trim()) return [];

    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Models API error (${response.status}): ${errText.slice(0, 100)}`);
      }

      const data = await response.json();
      const rawModels: any[] = data.models || [];

      // Filter for models supporting generateContent, excluding embeddings/images
      const usable = rawModels.filter((m) => {
        const methods: string[] = m.supportedGenerationMethods || [];
        const name: string = m.name || '';
        return (
          methods.includes('generateContent') &&
          !name.includes('embedding') &&
          !name.includes('aqa') &&
          !name.includes('imagen')
        );
      });

      return usable.map((m) => {
        const cleanId = m.name.replace(/^models\//, '');
        return {
          id: cleanId,
          displayName: m.displayName || cleanId,
          description: m.description
        };
      });
    } catch (err: any) {
      clearTimeout(timeoutId);
      throw err;
    }
  }

  // Safe helper to invoke Gemini REST API with adaptive thinkingLevel, timeout step-down & retry
  public async callGeminiJson<T>(
    prompt: string,
    apiKey: string,
    model: string = DEFAULT_GEMINI_MODEL,
    systemPrompt?: string,
    options?: GeminiCallOptions
  ): Promise<T> {
    const formattedModel = model.startsWith('models/') ? model : `models/${model}`;
    const url = `https://generativelanguage.googleapis.com/v1beta/${formattedModel}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    const taskKind: BotTaskKind = options?.taskKind || 'fast';
    const timeoutMs = getTimeoutMs(model, taskKind);

    let currentThinking = resolveInitialThinkingLevel(
      model,
      options?.thinkingLevel || 'auto',
      taskKind
    );

    let lastError: Error | null = null;

    // Up to 3 attempts so timeouts can step down thinkingLevel (e.g. MEDIUM -> LOW -> MINIMAL/OFF)
    for (let attempt = 0; attempt < 3; attempt++) {
      const generationConfig: Record<string, any> = {
        response_mime_type: 'application/json',
        temperature: 0.7
      };
      const thinkingConfig = buildThinkingConfig(currentThinking);
      if (thinkingConfig) {
        generationConfig.thinkingConfig = thinkingConfig;
      }

      const body: any = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig
      };

      if (systemPrompt?.trim()) {
        body.systemInstruction = {
          parts: [{ text: systemPrompt.trim() }]
        };
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          // If model doesn't support thinkingConfig, immediately strip it and retry
          if (
            response.status === 400 &&
            currentThinking !== 'OFF' &&
            /thinking/i.test(errText)
          ) {
            currentThinking = 'OFF';
            continue;
          }
          throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 150)}`);
        }

        const data = await response.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];

        // Filter out thought parts from thinking models
        const contentParts = parts.filter((p: any) => !p.thought && typeof p.text === 'string');
        const rawText =
          contentParts.length > 0
            ? contentParts.map((p: any) => p.text).join('\n')
            : parts[0]?.text || '';

        if (!rawText.trim()) {
          throw new Error('Empty response from Gemini');
        }

        // Clean markdown code fences if present
        let cleanText = rawText.trim();
        if (cleanText.startsWith('```')) {
          cleanText = cleanText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
        }

        try {
          return JSON.parse(cleanText) as T;
        } catch {
          // Fallback: search for first { and last }
          const match = cleanText.match(/\{[\s\S]*\}/);
          if (match) {
            return JSON.parse(match[0]) as T;
          }
          throw new Error(`Invalid JSON returned: ${cleanText.slice(0, 80)}`);
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        lastError = err;

        // Step down thinking level on timeout before next attempt
        const isTimeout = err?.name === 'AbortError' || /abort|timeout/i.test(String(err?.message || ''));
        if (isTimeout) {
          const lower = getNextLowerThinkingLevel(currentThinking);
          if (lower !== null) {
            currentThinking = lower;
            continue;
          }
        }

        // Only backoff-retry transient non-timeout errors once more (2 total tries)
        if (attempt >= 1) {
          break;
        }
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }

    throw lastError || new Error('Gemini request failed.');
  }

  // Helper for Gemini Decisions API (gemini-decision-2 / zero-output-token calibrated choice & score)
  public async callGeminiDecisions(
    input: string,
    questions: Record<string, any>,
    apiKey: string,
    model: string = 'gemini-decision-2'
  ): Promise<Record<string, any>> {
    const cleanModel = model.replace(/^models\//, '');
    const url = 'https://generativelanguage.googleapis.com/v1beta/decisions';
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim()
        },
        body: JSON.stringify({ model: cleanModel, input, questions }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Decisions API error (${response.status}): ${errText.slice(0, 140)}`);
      }
      const data = await response.json();
      return data?.answers || {};
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
  }

  private pickBestDistinctTriple(
    probsByClue: [Record<string, number>, Record<string, number>, Record<string, number>]
  ): [number, number, number] {
    const digits = [1, 2, 3, 4];
    let best: [number, number, number] = [1, 2, 3];
    let bestScore = -1;
    for (const a of digits) {
      for (const b of digits) {
        if (b === a) continue;
        for (const c of digits) {
          if (c === a || c === b) continue;
          const score =
            (probsByClue[0][String(a)] || 0) +
            (probsByClue[1][String(b)] || 0) +
            (probsByClue[2][String(c)] || 0);
          if (score > bestScore) {
            bestScore = score;
            best = [a, b, c];
          }
        }
      }
    }
    return best;
  }

  // Generate a Guess for Spectrum
  public async generateSpectrumGuess(
    botType: BotType,
    poles: { left: string; right: string },
    clue: string,
    apiKey?: string,
    model?: string,
    systemPrompt?: string,
    thinkingLevel?: ThinkingPreference
  ): Promise<BotGuessResult> {
    // If Local on-device bot (Xenova/bge-small-en-v1.5)
    if (botType === 'local') {
      try {
        return await localBotService.generateSpectrumGuess(poles, clue);
      } catch {
        return this.generateChaosGuess();
      }
    }

    // If Gemini Decisions API (gemini-decision-2) is selected for guessing
    if (botType === 'gemini' && apiKey?.trim() && isDecisionModel(model || '')) {
      try {
        const input = `Spectrum game scale: 0 = "${poles.left}", 100 = "${poles.right}". Clue: "${clue}".`;
        const answers = await this.callGeminiDecisions(
          input,
          {
            rating: {
              type: 'score',
              instructions: `Rate where "${clue}" falls between "${poles.left}" (1) and "${poles.right}" (11).`,
              options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']
            }
          },
          apiKey,
          model || 'gemini-decision-2'
        );
        const rawScore = Number(answers?.rating?.score);
        if (!Number.isNaN(rawScore)) {
          // Map 1..11 rubric expected value onto 0..100 dial
          const scaled = Math.max(0, Math.min(100, Math.round(((rawScore - 1) / 10) * 100)));
          const conf = answers?.rating?.confidence;
          const confText = typeof conf === 'number' ? ` (${Math.round(conf * 100)}% conf)` : '';
          return {
            guess: scaled,
            reasoning: `Gemini Decision scored ${scaled}/100 between ${poles.left} and ${poles.right}${confText}.`
          };
        }
      } catch {
        return this.generateChaosGuess();
      }
    }

    // If Gemini bot and API key is provided
    if (botType === 'gemini' && apiKey?.trim()) {
      try {
        const prompt = `You are playing Spectrum. The clue was "${clue}", give that a rating from 0 to 100, where 0 is ${poles.left} and 100 is ${poles.right}.

Respond with a JSON object in this exact schema:
{
  "rating": <number between 0 and 100>,
  "reasoning": "<a concise 1-sentence explanation of why you gave this rating>"
}`;

        const result = await this.callGeminiJson<any>(
          prompt,
          apiKey,
          model || DEFAULT_GEMINI_MODEL,
          systemPrompt,
          { thinkingLevel, taskKind: 'fast' }
        );

        // Robust parsing: check rating, guess, score, value, number
        let rawRating =
          result?.rating ?? result?.guess ?? result?.score ?? result?.value ?? result?.number;

        let parsedNum: number | null = null;
        if (typeof rawRating === 'number' && !isNaN(rawRating)) {
          parsedNum = rawRating;
        } else if (typeof rawRating === 'string') {
          // Extract numeric digits, e.g. "75%", "75 out of 100", "~75"
          const match = rawRating.match(/-?\d+(?:\.\d+)?/);
          if (match) {
            parsedNum = parseFloat(match[0]);
          }
        }

        // Fallback: scan JSON representation for rating or guess keys if parsedNum is still null
        if (parsedNum === null) {
          const str = JSON.stringify(result || '');
          const match = str.match(/"(?:rating|guess|score|value)":\s*"?(-?\d+(?:\.\d+)?)/i);
          if (match) {
            parsedNum = parseFloat(match[1]);
          }
        }

        // Preserve genuine 0 ratings (do NOT use falsy `parsedNum || 50`)
        const finalNum = parsedNum !== null && !isNaN(parsedNum) ? parsedNum : 50;
        const clampedGuess = Math.max(0, Math.min(100, Math.round(finalNum)));

        const reasoning =
          result?.reasoning && typeof result.reasoning === 'string' && result.reasoning.trim()
            ? result.reasoning.trim()
            : `Rated ${clampedGuess} between ${poles.left} and ${poles.right}.`;

        return {
          guess: clampedGuess,
          reasoning
        };
      } catch {
        // Fallback gracefully to Chaos Bot if API fails
        return this.generateChaosGuess();
      }
    }

    // Otherwise: Chaos Bot ("Guess Goblin")
    return this.generateChaosGuess();
  }

  // Chaos Bot Guess generator
  public generateChaosGuess(): BotGuessResult {
    // Generate a lively, varied random roll across 5 to 95
    const min = 5;
    const max = 95;
    const guess = Math.floor(Math.random() * (max - min + 1)) + min;

    const excuse = CHAOS_EXCUSES[Math.floor(Math.random() * CHAOS_EXCUSES.length)];
    return {
      guess,
      reasoning: `Guess Goblin: ${excuse}`
    };
  }

  // Generate Clue for Spectrum
  public async generateSpectrumClue(
    botType: BotType,
    poles: { left: string; right: string },
    target: number,
    apiKey?: string,
    model?: string,
    systemPrompt?: string,
    thinkingLevel?: ThinkingPreference
  ): Promise<BotClueResult> {
    if (botType === 'local') {
      try {
        return await localBotService.generateSpectrumClue(poles, target);
      } catch {
        const clue = CHAOS_CLUES[Math.floor(Math.random() * CHAOS_CLUES.length)];
        const excuse = CHAOS_CLUE_EXCUSES[Math.floor(Math.random() * CHAOS_CLUE_EXCUSES.length)];
        return { clue, reasoning: excuse };
      }
    }

    if (botType === 'gemini' && apiKey?.trim()) {
      try {
        const prompt = `You are giving a clue in the game Spectrum. On a scale from ${poles.left} (0) to ${poles.right} (100), you need to name a clue that will make the players guess your secret number: ${target}.

Rules:
- Do not use either pole word ("${poles.left}" or "${poles.right}"), or any synonyms, in your clue.
- The clue should be 2 to 5 words.
- The clue should be a noun, not a description, and should be fairly specific.
- Example 1: On a scale from "Scary" to "Pleasant", you are encouraged to offer "A Shark", or "A Purring Kitten", whereas a bad clue might be "Something that makes a knocking noise at night", or "Someone who hugs you".
- Example 2: On a scale from "Snack" to "Meal", you are encouraged to offer something like "A handful of loose pumpkin seeds", or "Roast turkey with mashed potatoes" and discouraged from offering "Something quick", or "Something that fills you up".

Respond with JSON in this schema:
{
  "clue": "<noun clue, 2-5 words>",
  "reasoning": "<a concise 1-sentence explanation of why you chose this clue for target ${target}>"
}`;

        const creativeModel = isDecisionModel(model || '') ? DEFAULT_GEMINI_MODEL : model || DEFAULT_GEMINI_MODEL;
        const result = await this.callGeminiJson<any>(
          prompt,
          apiKey,
          creativeModel,
          systemPrompt,
          { thinkingLevel, taskKind: 'creative' }
        );
        if (result?.clue && typeof result.clue === 'string') {
          return {
            clue: result.clue.trim(),
            reasoning: typeof result.reasoning === 'string' ? result.reasoning.trim() : undefined
          };
        }
      } catch {
        // Fallback
      }
    }

    // Chaos fallback clue
    const clue = CHAOS_CLUES[Math.floor(Math.random() * CHAOS_CLUES.length)];
    const excuse = CHAOS_CLUE_EXCUSES[Math.floor(Math.random() * CHAOS_CLUE_EXCUSES.length)];
    return { clue, reasoning: `Guess Goblin: ${excuse}` };
  }

  // ==========================================
  // Cipher Bot Functions
  // ==========================================

  public async generateCipherClues(
    botType: BotType,
    secretCode: [number, number, number],
    keywords: TeamKeywords,
    apiKey?: string,
    model?: string,
    systemPrompt?: string,
    usedClues?: string[],
    thinkingLevel?: ThinkingPreference
  ): Promise<CipherBotCluesResult> {
    if (botType === 'local') {
      try {
        return await localBotService.generateCipherClues(secretCode, keywords, usedClues);
      } catch {
        return {
          clues: getRandomChaosClues(),
          reasoning: 'Guess Goblin: Local AI fell back to random chaos clues.'
        };
      }
    }

    if (botType === 'gemini' && apiKey?.trim()) {
      try {
        const word1 = keywords[secretCode[0]] || `Word #${secretCode[0]}`;
        const word2 = keywords[secretCode[1]] || `Word #${secretCode[1]}`;
        const word3 = keywords[secretCode[2]] || `Word #${secretCode[2]}`;

        const prompt = `You are giving clues in Cipher, a 4-keyword code deduction party game.
Your team's 4 secret keywords are:
1: ${keywords[1]}
2: ${keywords[2]}
3: ${keywords[3]}
4: ${keywords[4]}

Your secret 3-digit code is: ${secretCode.join(' - ')}.
You must give 3 distinct clues in exact code order:
- Clue 1 corresponds to Keyword #${secretCode[0]} ("${word1}")
- Clue 2 corresponds to Keyword #${secretCode[1]} ("${word2}")
- Clue 3 corresponds to Keyword #${secretCode[2]} ("${word3}")

Rules:
- Each clue must be a 1 to 2 word phrase.
- Do not use the keyword itself, or direct rhymes/translations.
- Make the clues creative so your teammates can guess which keyword is which, but subtle enough to confuse the opposing team.

Respond with JSON in this schema:
{
  "clues": ["<clue for #${secretCode[0]}>", "<clue for #${secretCode[1]}>", "<clue for #${secretCode[2]}>"],
  "reasoning": "<1-sentence summary of your clue choices>"
}`;

        const creativeModel = isDecisionModel(model || '') ? DEFAULT_GEMINI_MODEL : model || DEFAULT_GEMINI_MODEL;
        const result = await this.callGeminiJson<any>(
          prompt,
          apiKey,
          creativeModel,
          systemPrompt,
          { thinkingLevel, taskKind: 'creative' }
        );

        if (Array.isArray(result?.clues) && result.clues.length >= 3) {
          const c1 = String(result.clues[0]).trim();
          const c2 = String(result.clues[1]).trim();
          const c3 = String(result.clues[2]).trim();
          if (c1 && c2 && c3) {
            return {
              clues: [c1, c2, c3],
              reasoning: typeof result.reasoning === 'string' ? result.reasoning.trim() : undefined
            };
          }
        }
      } catch {
        // Fallback
      }
    }

    return {
      clues: getRandomChaosClues(),
      reasoning: 'Guess Goblin: rolled dice and picked words out of a cosmic hat.'
    };
  }

  public async generateCipherDecryptGuess(
    botType: BotType,
    clues: [string, string, string],
    keywords: TeamKeywords,
    apiKey?: string,
    model?: string,
    systemPrompt?: string,
    thinkingLevel?: ThinkingPreference,
    ownClueHistory?: { [slot: number]: string[] },
    teamChatContext?: string
  ): Promise<CipherBotGuessResult> {
    if (botType === 'local') {
      try {
        return await localBotService.generateCipherDecryptGuess(clues, keywords);
      } catch {
        return {
          guess: getRandomDistinctDigits(),
          reasoning: 'Guess Goblin: Local AI fell back to random guess.'
        };
      }
    }

    const historyLines = ownClueHistory
      ? [1, 2, 3, 4]
          .map((slot) => `Slot ${slot} (${keywords[slot] || '?'}): ${ownClueHistory[slot]?.length ? ownClueHistory[slot].join(', ') : '(no past clues)'}`)
          .join('\n')
      : '';

    if (botType === 'gemini' && apiKey?.trim() && isDecisionModel(model || '')) {
      try {
        const input = [
          `Team keywords:\n1: ${keywords[1]}\n2: ${keywords[2]}\n3: ${keywords[3]}\n4: ${keywords[4]}`,
          historyLines ? `Past team clues by slot:\n${historyLines}` : '',
          teamChatContext ? `Recent teammate discussion:\n${teamChatContext}` : '',
          `New clues: 1) "${clues[0]}", 2) "${clues[1]}", 3) "${clues[2]}".`
        ].filter(Boolean).join('\n\n');
        const answers = await this.callGeminiDecisions(
          input,
          {
            c0: { type: 'choice', instructions: `Which keyword (1-4) matches clue "${clues[0]}"?`, options: ['1', '2', '3', '4'] },
            c1: { type: 'choice', instructions: `Which keyword (1-4) matches clue "${clues[1]}"?`, options: ['1', '2', '3', '4'] },
            c2: { type: 'choice', instructions: `Which keyword (1-4) matches clue "${clues[2]}"?`, options: ['1', '2', '3', '4'] }
          },
          apiKey,
          model || 'gemini-decision-2'
        );
        const probsByClue: [Record<string, number>, Record<string, number>, Record<string, number>] = [
          answers?.c0?.probabilities || { [answers?.c0?.choice]: 1 },
          answers?.c1?.probabilities || { [answers?.c1?.choice]: 1 },
          answers?.c2?.probabilities || { [answers?.c2?.choice]: 1 }
        ];
        const triple = this.pickBestDistinctTriple(probsByClue);
        return {
          guess: triple,
          reasoning: formatDecisionsRationale(clues, triple, probsByClue, (slot) => keywords[slot] || '')
        };
      } catch {
        return {
          guess: getRandomDistinctDigits(),
          reasoning: 'Guess Goblin: Gemini Decision fell back to random guess.'
        };
      }
    }

    if (botType === 'gemini' && apiKey?.trim()) {
      try {
        const prompt = `You are decrypting your teammate's code in Cipher, a 4-keyword code deduction party game.
Your team's 4 secret keywords are:
1: ${keywords[1]}
2: ${keywords[2]}
3: ${keywords[3]}
4: ${keywords[4]}
${historyLines ? `\nYour team's past clues by slot:\n${historyLines}\n` : ''}${teamChatContext ? `\nRecent teammate chat:\n${teamChatContext}\n` : ''}
Your teammate transmitted these 3 clues:
1. "${clues[0]}"
2. "${clues[1]}"
3. "${clues[2]}"

Match each clue to the keyword (1, 2, 3, or 4) it most strongly relates to.
The 3 digits must be distinct numbers chosen from [1, 2, 3, 4].

Respond with JSON in this schema:
{
  "guess": [digit1, digit2, digit3],
  "reasoning": "<1-sentence explanation of keyword matches>"
}`;

        const result = await this.callGeminiJson<any>(
          prompt,
          apiKey,
          model || DEFAULT_GEMINI_MODEL,
          systemPrompt,
          { thinkingLevel, taskKind: 'fast' }
        );

        const parsedDigits = this.extractThreeDistinctDigits(result?.guess);
        if (parsedDigits) {
          return {
            guess: parsedDigits,
            reasoning: typeof result.reasoning === 'string' ? result.reasoning.trim() : undefined
          };
        }
      } catch {
        // Fallback
      }
    }

    return {
      guess: getRandomDistinctDigits(),
      reasoning: 'Guess Goblin: made a wild guess into the ether.'
    };
  }

  public async generateCipherInterceptGuess(
    botType: BotType,
    clues: [string, string, string],
    clueHistory: { [slot: number]: string[] },
    apiKey?: string,
    model?: string,
    systemPrompt?: string,
    thinkingLevel?: ThinkingPreference,
    opponentNotes?: { [slot: number]: string },
    teamChatContext?: string
  ): Promise<CipherBotGuessResult> {
    if (botType === 'local') {
      try {
        return await localBotService.generateCipherInterceptGuess(clues, clueHistory);
      } catch {
        return {
          guess: getRandomDistinctDigits(),
          reasoning: 'Guess Goblin: Local AI fell back to random intercept.'
        };
      }
    }

    const notesLines = opponentNotes
      ? [1, 2, 3, 4]
          .filter((slot) => opponentNotes[slot]?.trim())
          .map((slot) => `Slot ${slot} note: ${opponentNotes[slot].trim()}`)
          .join('\n')
      : '';

    if (botType === 'gemini' && apiKey?.trim() && isDecisionModel(model || '')) {
      try {
        const historySummary = [1, 2, 3, 4]
          .map((slot) => `Slot ${slot}: ${clueHistory[slot]?.length ? clueHistory[slot].join(', ') : '(no clues yet)'}`)
          .join('\n');
        const input = [
          `Past opponent clues by slot:\n${historySummary}`,
          notesLines ? `Your team's deduction notes:\n${notesLines}` : '',
          teamChatContext ? `Recent teammate discussion:\n${teamChatContext}` : '',
          `New clues: 1) "${clues[0]}", 2) "${clues[1]}", 3) "${clues[2]}".`
        ].filter(Boolean).join('\n\n');
        const answers = await this.callGeminiDecisions(
          input,
          {
            c0: { type: 'choice', instructions: `Which slot (1-4) matches clue "${clues[0]}"?`, options: ['1', '2', '3', '4'] },
            c1: { type: 'choice', instructions: `Which slot (1-4) matches clue "${clues[1]}"?`, options: ['1', '2', '3', '4'] },
            c2: { type: 'choice', instructions: `Which slot (1-4) matches clue "${clues[2]}"?`, options: ['1', '2', '3', '4'] }
          },
          apiKey,
          model || 'gemini-decision-2'
        );
        const probsByClue: [Record<string, number>, Record<string, number>, Record<string, number>] = [
          answers?.c0?.probabilities || { [answers?.c0?.choice]: 1 },
          answers?.c1?.probabilities || { [answers?.c1?.choice]: 1 },
          answers?.c2?.probabilities || { [answers?.c2?.choice]: 1 }
        ];
        const triple = this.pickBestDistinctTriple(probsByClue);
        return {
          guess: triple,
          reasoning: formatDecisionsRationale(clues, triple, probsByClue)
        };
      } catch {
        return {
          guess: getRandomDistinctDigits(),
          reasoning: 'Guess Goblin: Gemini Decision fell back to random intercept.'
        };
      }
    }

    if (botType === 'gemini' && apiKey?.trim()) {
      try {
        const historySummary = [1, 2, 3, 4]
          .map(slot => `Slot ${slot}: ${clueHistory[slot]?.length ? clueHistory[slot].join(', ') : '(no clues yet)'}`)
          .join('\n');

        const prompt = `You are attempting to intercept the opponent's secret code in Cipher, a 4-keyword code deduction party game.
You do not know their secret keywords, but you know their past clues:
${historySummary}
${notesLines ? `\nYour team's deduction notes:\n${notesLines}\n` : ''}${teamChatContext ? `\nRecent teammate chat:\n${teamChatContext}\n` : ''}
Their 3 clues for this round are:
1. "${clues[0]}"
2. "${clues[1]}"
3. "${clues[2]}"

Deduce which slot (1, 2, 3, or 4) each clue belongs to. Connect common themes or past associations. If a slot has no history, make an educated guess.
The 3 digits must be distinct numbers chosen from [1, 2, 3, 4].

Respond with JSON in this schema:
{
  "guess": [digit1, digit2, digit3],
  "reasoning": "<1-sentence explanation of deduction>"
}`;

        const result = await this.callGeminiJson<any>(
          prompt,
          apiKey,
          model || DEFAULT_GEMINI_MODEL,
          systemPrompt,
          { thinkingLevel, taskKind: 'fast' }
        );

        const parsedDigits = this.extractThreeDistinctDigits(result?.guess);
        if (parsedDigits) {
          return {
            guess: parsedDigits,
            reasoning: typeof result.reasoning === 'string' ? result.reasoning.trim() : undefined
          };
        }
      } catch {
        // Fallback
      }
    }

    return {
      guess: getRandomDistinctDigits(),
      reasoning: 'Guess Goblin: intercepted on pure intuition.'
    };
  }

  public async generateCancelOutHint(
    botType: BotType,
    targetWord: string,
    apiKey?: string,
    model: string = DEFAULT_GEMINI_MODEL,
    systemPrompt?: string,
    thinkingLevel: ThinkingPreference = 'auto'
  ): Promise<{ hint: string; reasoning: string }> {
    if (botType === 'local') {
      try {
        return await localBotService.generateCancelOutHint(targetWord);
      } catch {
        return {
          hint: pickChaosCancelOutHint(targetWord),
          reasoning: 'Guess Goblin: local AI unavailable, picked fallback hint.'
        };
      }
    }

    if (botType === 'gemini' && apiKey?.trim()) {
      const prompt = `You are playing a cooperative 1-word hint party game ("Cancel-Out").
Secret target word: "${targetWord}".
Goal: Give ONE clever, specific single-word hint that helps your teammate guess "${targetWord}" WITHOUT duplicating what other teammates might write.
Negative constraints:
- Output MUST be exactly 1 word (no spaces, no hyphenated phrases).
- Do NOT write "${targetWord}" or any plural/stem/variant of it.
- Avoid the single most obvious dictionary synonym so you don't cancel out another player.
Return JSON: { "hint": "WORD", "reasoning": "brief 1-line rationale" }`;

      try {
        const result = await this.callGeminiJson<{ hint?: string; reasoning?: string }>(
          prompt,
          apiKey,
          model,
          systemPrompt,
          { thinkingLevel, taskKind: 'creative' }
        );
        const oneWord = String(result?.hint || '')
          .trim()
          .split(/\s+/)[0]
          ?.replace(/[^a-zA-Z0-9'-]/g, '');
        if (oneWord && oneWord.toLowerCase() !== targetWord.toLowerCase()) {
          return {
            hint: oneWord.toUpperCase(),
            reasoning: typeof result?.reasoning === 'string' ? result.reasoning.trim() : 'Gemini sideways hint.'
          };
        }
      } catch {
        // Fallback below
      }
    }

    return {
      hint: pickChaosCancelOutHint(targetWord),
      reasoning: 'Guess Goblin: dropped a wild one-word hint.'
    };
  }

  public async generateCancelOutGuess(
    botType: BotType,
    survivingHints: string[],
    cancelledCount: number,
    candidates: string[] = CANCEL_OUT_WORDS,
    apiKey?: string,
    model: string = DEFAULT_GEMINI_MODEL,
    systemPrompt?: string,
    thinkingLevel: ThinkingPreference = 'auto'
  ): Promise<{ guess: string; reasoning: string }> {
    const cleanHints = survivingHints.map((h) => h.trim()).filter(Boolean);

    if (botType === 'local') {
      try {
        return await localBotService.generateCancelOutGuess(cleanHints, candidates);
      } catch {
        const pick = candidates[Math.floor(Math.random() * candidates.length)] || 'PASS';
        return {
          guess: pick,
          reasoning: 'Guess Goblin: local AI unavailable, took a blind shot.'
        };
      }
    }

    if (botType === 'gemini' && apiKey?.trim()) {
      const hintLine =
        cleanHints.length > 0
          ? `Surviving hints: ${cleanHints.map((h) => `"${h}"`).join(', ')}.`
          : 'ALL hints were cancelled! You must make a blind guess from the candidate pool.';
      const prompt = `You are the guesser in a cooperative 1-word hint party game ("Cancel-Out").
${hintLine}
Cancelled duplicate/invalid hints count: ${cancelledCount} (you do NOT know what they said).
Candidate words (pick the best single word): ${candidates.join(', ')}.
Return JSON: { "guess": "WORD", "reasoning": "brief 1-line rationale" }`;

      try {
        const result = await this.callGeminiJson<{ guess?: string; reasoning?: string }>(
          prompt,
          apiKey,
          model,
          systemPrompt,
          { thinkingLevel, taskKind: 'fast' }
        );
        const rawGuess = String(result?.guess || '').trim().split(/\s+/)[0] || '';
        if (rawGuess) {
          return {
            guess: rawGuess.toUpperCase(),
            reasoning: typeof result?.reasoning === 'string' ? result.reasoning.trim() : 'Gemini deduction.'
          };
        }
      } catch {
        // Fallback below
      }
    }

    const pick = candidates[Math.floor(Math.random() * candidates.length)] || 'PASS';
    return {
      guess: pick,
      reasoning:
        cleanHints.length === 0
          ? 'Guess Goblin: all hints got crossed out — pure blind guess!'
          : 'Guess Goblin: guessed from pure vibes.'
    };
  }

  private extractThreeDistinctDigits(raw: any): [number, number, number] | null {
    let list: number[] = [];
    if (Array.isArray(raw)) {
      list = raw.map(v => parseInt(String(v), 10)).filter(n => n >= 1 && n <= 4);
    } else if (typeof raw === 'string') {
      const matches = raw.match(/[1-4]/g);
      if (matches) {
        list = matches.map(m => parseInt(m, 10));
      }
    }

    const unique = Array.from(new Set(list));
    if (unique.length >= 3) {
      return [unique[0], unique[1], unique[2]];
    }

    const missing = [1, 2, 3, 4].filter(d => !unique.includes(d));
    while (unique.length < 3 && missing.length > 0) {
      unique.push(missing.shift()!);
    }

    if (unique.length >= 3) {
      return [unique[0], unique[1], unique[2]];
    }

    return null;
  }
}

export interface CipherBotCluesResult {
  clues: [string, string, string];
  reasoning?: string;
}

export interface CipherBotGuessResult {
  guess: [number, number, number];
  reasoning?: string;
}

const CHAOS_CIPHER_CLUES = [
  'Banana', 'Laser', 'Spaceship', 'Mystery', 'Pineapple',
  'Velociraptor', 'Disco', 'Gravity', 'Waffle', 'Matrix',
  'Thunder', 'Volcano', 'Submarine', 'Tornado', 'Cactus',
  'Penguin', 'Ninja', 'Galaxy', 'Trombone', 'Bicycle',
  'Pyramid', 'Wizard', 'Treasure', 'Meteor', 'Bubble'
];

function getRandomChaosClues(): [string, string, string] {
  const shuffled = [...CHAOS_CIPHER_CLUES].sort(() => Math.random() - 0.5);
  return [shuffled[0], shuffled[1], shuffled[2]];
}

function getRandomDistinctDigits(): [number, number, number] {
  const digits = [1, 2, 3, 4].sort(() => Math.random() - 0.5);
  return [digits[0], digits[1], digits[2]];
}

export const botService = new BotService();
