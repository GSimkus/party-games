import { BotType } from '../types/network';
import { SketchStroke } from '../types/sketch';
import { buildChaosDoodle, buildProceduralDoodle } from '../games/sketch/doodleLibrary';
import { CHAOS_CAPTIONS, getDecoyBluffs, getPromptMetadata } from '../games/sketch/sketchPrompts';
import { renderStrokesToWebP } from '../games/sketch/SketchCanvas';
import { compileShapePrimitive } from '../games/sketch/shapePrimitives';
import { DEFAULT_GEMINI_MODEL, botService } from './botService';
import {
  ThinkingPreference,
  buildThinkingConfig,
  getNextLowerThinkingLevel,
  getTimeoutMs,
  isDecisionModel,
  resolveInitialThinkingLevel
} from './geminiPresets';

function stripDataUrlPrefix(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function callGeminiVisionJson<T>(
  prompt: string,
  imageDataUrl: string,
  apiKey: string,
  model: string = DEFAULT_GEMINI_MODEL,
  systemPrompt?: string,
  thinkingPreference: ThinkingPreference = 'auto'
): Promise<T> {
  const parsed = stripDataUrlPrefix(imageDataUrl);
  if (!parsed) throw new Error('Invalid drawing image data.');

  const formattedModel = model.startsWith('models/') ? model : `models/${model}`;
  const url = `https://generativelanguage.googleapis.com/v1beta/${formattedModel}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  const timeoutMs = getTimeoutMs(model, 'creative');
  let currentThinking = resolveInitialThinkingLevel(model, thinkingPreference, 'creative');

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const generationConfig: Record<string, any> = {
      response_mime_type: 'application/json',
      temperature: 0.85
    };
    const thinkingConfig = buildThinkingConfig(currentThinking);
    if (thinkingConfig) {
      generationConfig.thinkingConfig = thinkingConfig;
    }

    const body: any = {
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: parsed.mimeType, data: parsed.data } }
          ]
        }
      ],
      generationConfig
    };

    if (systemPrompt?.trim()) {
      body.systemInstruction = { parts: [{ text: systemPrompt.trim() }] };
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
        if (response.status === 400 && currentThinking !== 'OFF' && /thinking/i.test(errText)) {
          currentThinking = 'OFF';
          continue;
        }
        throw new Error(`Gemini Vision error (${response.status}): ${errText.slice(0, 120)}`);
      }

      const data = await response.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const contentParts = parts.filter((p: any) => !p.thought && typeof p.text === 'string');
      let cleanText =
        contentParts.length > 0
          ? contentParts.map((p: any) => p.text).join('\n').trim()
          : (parts[0]?.text || '').trim();

      if (cleanText.startsWith('```')) {
        cleanText = cleanText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      }
      try {
        return JSON.parse(cleanText) as T;
      } catch {
        const match = cleanText.match(/\{[\s\S]*\}/);
        if (match) return JSON.parse(match[0]) as T;
        throw new Error(`Invalid Vision JSON: ${cleanText.slice(0, 80)}`);
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      lastError = err;
      const isTimeout = err?.name === 'AbortError' || /abort|timeout/i.test(String(err?.message || ''));
      if (isTimeout) {
        const lower = getNextLowerThinkingLevel(currentThinking);
        if (lower !== null) {
          currentThinking = lower;
          continue;
        }
      }
      if (attempt >= 1) break;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastError || new Error('Gemini Vision failed.');
}

function normalizeGeminiDrawing(raw: any): SketchStroke[] {
  const valid: SketchStroke[] = [];

  // Optional canvas background color
  if (typeof raw?.bg === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(raw.bg.trim())) {
    valid.push({ kind: 'bg', color: raw.bg.trim(), width: 0, pts: [] });
  }

  // Optional high-level shape primitives (compiled into crisp closed strokes + fills)
  if (Array.isArray(raw?.shapes)) {
    for (const shape of raw.shapes.slice(0, 28)) {
      const compiled = compileShapePrimitive(shape);
      if (compiled.length > 0) {
        valid.push(...compiled);
      }
    }
  }

  const rawStrokes = Array.isArray(raw) ? raw : raw?.strokes;
  if (Array.isArray(rawStrokes)) {
    for (const item of rawStrokes.slice(0, 48)) {
      const ptsRaw = item?.pts;
      if (!Array.isArray(ptsRaw) || ptsRaw.length < 2) continue;
      const pts: [number, number][] = [];
      for (const pair of ptsRaw.slice(0, 60)) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const x = Number(pair[0]);
        const y = Number(pair[1]);
        if (Number.isNaN(x) || Number.isNaN(y)) continue;
        // Accept 0..100 integer grid or 0..1 float grid
        const nx = x > 1.5 || y > 1.5 ? x / 100 : x;
        const ny = x > 1.5 || y > 1.5 ? y / 100 : y;
        pts.push([
          Number(Math.max(0.03, Math.min(0.97, nx)).toFixed(3)),
          Number(Math.max(0.03, Math.min(0.97, ny)).toFixed(3))
        ]);
      }
      if (pts.length >= 2) {
        valid.push({
          kind: 'stroke',
          color: typeof item?.color === 'string' && item.color.startsWith('#') ? item.color : '#1f2022',
          width: typeof item?.width === 'number' && item.width > 0 && item.width < 0.08 ? item.width : 0.014,
          pts
        });
      }
    }
  }

  // Optional bucket flood-fills applied AFTER outlines so closed shapes stay clean
  if (Array.isArray(raw?.fills)) {
    for (const f of raw.fills.slice(0, 12)) {
      const pt = f?.pt;
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const x = Number(pt[0]);
      const y = Number(pt[1]);
      if (Number.isNaN(x) || Number.isNaN(y)) continue;
      const nx = x > 1.5 || y > 1.5 ? x / 100 : x;
      const ny = x > 1.5 || y > 1.5 ? y / 100 : y;
      if (typeof f?.color === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(f.color.trim())) {
        valid.push({
          kind: 'fill',
          color: f.color.trim(),
          width: 0,
          pts: [],
          fillPt: [
            Number(Math.max(0.02, Math.min(0.98, nx)).toFixed(3)),
            Number(Math.max(0.02, Math.min(0.98, ny)).toFixed(3))
          ]
        });
      }
    }
  }

  return valid;
}

class SketchBotService {
  public async generateDrawing(
    botType: BotType,
    promptText: string,
    apiKey?: string,
    model?: string,
    systemPrompt?: string,
    thinkingLevel?: ThinkingPreference
  ): Promise<{ strokes: SketchStroke[]; imageDataUrl?: string }> {
    const promptMeta = getPromptMetadata(promptText);
    const drawablePrompt = promptMeta.visual_brief || promptText;

    if (botType === 'gemini' && apiKey?.trim()) {
      try {
        const visualHintLine = promptMeta.visual_brief
          ? `\nVisual staging hint: "${promptMeta.visual_brief}" (no written words or letters in the drawing!).`
          : '\nNo written words, letters, or numbers in the drawing!';
        const prompt = `Draw a recognizable, expressive, colorful vector doodle for the party-game prompt: "${promptText}".${visualHintLine}
Use a 0..100 coordinate canvas ([0,0] top-left, [100,100] bottom-right).
You may include:
- optional "bg" canvas background color (e.g. #fffdf8 cream, #dfeff5 sky, #e1f0e6 sage, #f3e7ce parchment, #1f2428 night)
- optional "shapes" (PREFERRED for crisp bodies, heads, wheels, hats, suns, buildings — include "fill" hex on solid objects so they don't render as hollow rings!)
  - { "shape": "ellipse", "cx": 50, "cy": 50, "rx": 18, "ry": 12, "stroke": "#1f2022", "fill": "#5aa6c8" }
  - { "shape": "circle", "cx": 50, "cy": 40, "r": 12, "stroke": "#1f2022", "fill": "#f2d64b" }
  - { "shape": "rect", "x": 30, "y": 40, "w": 40, "h": 30, "stroke": "#1f2022", "fill": "#c83e2b" }
  - { "shape": "triangle", "pts": [[50,20],[70,60],[30,60]], "stroke": "#1f2022", "fill": "#d9a441" }
  - { "shape": "arc", "cx": 50, "cy": 50, "r": 14, "startDeg": 15, "endDeg": 165, "stroke": "#1f2022" }
  - { "shape": "line", "x1": 20, "y1": 80, "x2": 80, "y2": 80, "stroke": "#1f2022" }
- 6 to 30 freehand "strokes" for expressive details (eyes, fins, legs, whiskers, action lines)
- optional "fills" (MS Paint bucket flood-fills inside closed freehand outlines using an interior point [x, y])

Allowed palette: #1f2022 (black), #ffffff (white), #7d7564 (gray), #6b4423 (brown), #e8be9e (peach/tan), #c83e2b (red), #e07a9a (pink), #e87d2d (orange), #c96a42 (terracotta), #d9a441 (mustard), #f2d64b (yellow), #5ca94f (grass green), #2e6f56 (forest green), #5aa6c8 (sky blue), #2b5b6c (deep teal), #6c4d82 (plum).

Schema:
{
  "bg": "#dfeff5",
  "shapes": [
    { "shape": "ellipse", "cx": 50, "cy": 56, "rx": 26, "ry": 16, "stroke": "#1f2022", "fill": "#5aa6c8" }
  ],
  "strokes": [
    { "color": "#1f2022", "pts": [[x1, y1], [x2, y2], [x3, y3]] }
  ],
  "fills": [
    { "color": "#f2d64b", "pt": [cx, cy] }
  ]
}`;
        const creativeModel = isDecisionModel(model || '') ? DEFAULT_GEMINI_MODEL : model || DEFAULT_GEMINI_MODEL;
        const result = await botService.callGeminiJson<any>(
          prompt,
          apiKey,
          creativeModel,
          systemPrompt,
          { thinkingLevel, taskKind: 'creative' }
        );
        const strokes = normalizeGeminiDrawing(result);
        if (strokes.filter((s) => (s.kind || 'stroke') === 'stroke').length >= 2) {
          return {
            strokes,
            imageDataUrl: renderStrokesToWebP(strokes, 448, 0.72) || undefined
          };
        }
      } catch {
        // Fallback to procedural doodle so Gemini never stalls a round
      }
      const fallbackStrokes = buildProceduralDoodle(drawablePrompt);
      return {
        strokes: fallbackStrokes,
        imageDataUrl: renderStrokesToWebP(fallbackStrokes, 384, 0.68) || undefined
      };
    }

    if (botType === 'local') {
      const strokes = buildProceduralDoodle(drawablePrompt);
      return {
        strokes,
        imageDataUrl: renderStrokesToWebP(strokes, 384, 0.68) || undefined
      };
    }

    // Chaos ("Guess Goblin")
    const strokes = buildChaosDoodle();
    return {
      strokes,
      imageDataUrl: renderStrokesToWebP(strokes, 384, 0.68) || undefined
    };
  }

  public async generateCaption(
    botType: BotType,
    strokes: SketchStroke[],
    imageDataUrl: string | undefined,
    category: string,
    excludeTexts: string[],
    mode: 'caption' | 'bluff',
    apiKey?: string,
    model?: string,
    systemPrompt?: string,
    thinkingLevel?: ThinkingPreference
  ): Promise<string> {
    if (botType === 'gemini' && apiKey?.trim()) {
      const dataUrl = imageDataUrl || renderStrokesToWebP(strokes, 448, 0.72);
      if (dataUrl) {
        try {
          const prompt =
            mode === 'bluff'
              ? `Look at this player's quick sketch from a bluff-and-vote party game. Invent ONE funny, plausible fake prompt (3 to 7 words) that could trick other players into voting for it. Do not explain it. Do not repeat: ${excludeTexts.slice(0, 5).join(', ')}.
Return JSON: { "text": "<3-7 word funny bluff>" }`
              : `Look at this quick sketch from a drawing-chain party game. Guess literally and humorously what it shows in 3 to 7 words.
Return JSON: { "text": "<3-7 word caption>" }`;

          const creativeModel = isDecisionModel(model || '') ? DEFAULT_GEMINI_MODEL : model || DEFAULT_GEMINI_MODEL;
          const res = await callGeminiVisionJson<any>(
            prompt,
            dataUrl,
            apiKey,
            creativeModel,
            systemPrompt,
            thinkingLevel
          );
          const text = typeof res?.text === 'string' ? res.text.trim() : '';
          if (text) return text.slice(0, 72);
        } catch {
          // Graceful fallback below
        }
      }
    }

    if (botType === 'local' || botType === 'gemini') {
      const decoys = getDecoyBluffs(category, excludeTexts, 1);
      if (decoys[0]) return decoys[0];
    }

    return CHAOS_CAPTIONS[Math.floor(Math.random() * CHAOS_CAPTIONS.length)];
  }

  public pickBotVote(optionIds: { id: string; authorId?: string; isTruth: boolean }[], botId: string): string {
    const allowed = optionIds.filter((o) => o.authorId !== botId);
    if (allowed.length === 0) return optionIds[0]?.id || '__truth__';
    return allowed[Math.floor(Math.random() * allowed.length)].id;
  }
}

export const sketchBotService = new SketchBotService();
