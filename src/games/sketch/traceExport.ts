import { APP_PROTOCOL } from '../../config/brand';
import { Player } from '../../types/network';
import { SketchGameState, SketchStroke } from '../../types/sketch';
import { getActiveBgColor, SKETCH_PAPER_BG } from './SketchCanvas';
import { areCaptionsTooSimilar } from './fuzzyDedupe';
import { getPromptMetadata, PromptBucket } from './sketchPrompts';

export const TRACE_SCHEMA_VERSION = '1.0' as const;
export const TRACE_PALETTE_VERSION = 'v1-16color' as const;
export const TRACE_PROMPT_SCHEMA_VERSION = '1.0' as const;
export const TRACE_CONSENT_VERSION = '2026-12-31-v1' as const;
const MAX_LOCAL_TRACES = 150;

export interface PlayerGuessEntry {
  text: string;
  was_correct?: boolean;
  round_stage?: 'caption' | 'guess';
  author_kind?: 'human' | 'gemini_human_voted';
}

export interface HumanTraceEvalSignals {
  guess_correct?: boolean | null;
  player_guesses?: Array<string | PlayerGuessEntry>;
  draw_duration_ms?: number;
  stroke_count?: number;
  truth_votes?: number;
  total_votes?: number;
}

export interface HumanTraceMeta {
  source: 'human_play';
  complexity: 'single' | 'combo' | 'scene' | 'zany';
  detail_intent: 'standard';
}

export interface HumanTraceRecord {
  schema_version: '1.0';
  palette_version: 'v1-16color';
  prompt_schema_version?: '1.0';
  consent_version: string;
  trace_id: string;
  prompt: string;
  prompt_id?: string;
  visual_brief?: string;
  prompt_bucket?: PromptBucket;
  canvas_aspect: '1:1' | '4:3';
  bg: string;
  strokes: SketchStroke[];
  flags: {
    has_eraser: boolean;
    has_flood_fill: boolean;
  };
  meta?: HumanTraceMeta;
  eval_signals?: HumanTraceEvalSignals;
}

export interface PreferenceVoteRecord {
  schema_version: '1.0';
  consent_version: string;
  vote_id: string;
  prompt: string;
  candidate_a_id: string;
  candidate_b_id: string;
  winner: 'a' | 'b' | 'tie' | 'both_bad';
  source: 'human_explicit' | 'game_outcome';
}

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function clampRound4(n: number): number {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
  return Math.round(clamped * 10000) / 10000;
}

export function sanitizeStrokesForTrace(strokes: SketchStroke[]): SketchStroke[] {
  return strokes.map((s) => {
    const kind = s.kind || 'stroke';
    const clean: SketchStroke = {
      kind,
      color: s.color || '#1f2022',
      width: typeof s.width === 'number' && Number.isFinite(s.width) ? s.width : 0,
      pts: Array.isArray(s.pts)
        ? s.pts.map(([x, y]) => [clampRound4(x), clampRound4(y)] as [number, number])
        : []
    };
    if (s.fillPt && Array.isArray(s.fillPt) && s.fillPt.length >= 2) {
      clean.fillPt = [clampRound4(s.fillPt[0]), clampRound4(s.fillPt[1])];
    }
    if (s.isEraser) {
      clean.isEraser = true;
    }
    return clean;
  });
}

export function buildHumanTraceRecord(params: {
  prompt: string;
  strokes: SketchStroke[];
  canvasAspect?: '1:1' | '4:3';
  evalSignals?: HumanTraceEvalSignals;
  traceId?: string;
}): HumanTraceRecord {
  const cleanStrokes = sanitizeStrokesForTrace(params.strokes);
  const hasEraser = cleanStrokes.some((s) => !!s.isEraser);
  const hasFloodFill = cleanStrokes.some((s) => s.kind === 'fill');
  const bg = getActiveBgColor(cleanStrokes) || SKETCH_PAPER_BG;
  const strokeCount = cleanStrokes.filter((s) => (s.kind || 'stroke') === 'stroke').length;
  const meta = getPromptMetadata(params.prompt);

  const sanitizedGuesses = params.evalSignals?.player_guesses
    ?.map((g): string | PlayerGuessEntry | null => {
      if (typeof g === 'string') {
        const t = g.trim().slice(0, 80);
        return t || null;
      }
      const t = g.text.trim().slice(0, 80);
      if (!t) return null;
      return {
        text: t,
        ...(g.was_correct !== undefined ? { was_correct: g.was_correct } : {}),
        ...(g.round_stage ? { round_stage: g.round_stage } : {}),
        ...(g.author_kind ? { author_kind: g.author_kind } : {})
      };
    })
    .filter((g): g is string | PlayerGuessEntry => g !== null);

  const complexityMap: Record<PromptBucket, HumanTraceMeta['complexity']> = {
    single_noun: 'single',
    two_object_combo: 'combo',
    action_scene: 'scene',
    zany_abstract: 'zany'
  };

  return {
    schema_version: TRACE_SCHEMA_VERSION,
    palette_version: TRACE_PALETTE_VERSION,
    prompt_schema_version: TRACE_PROMPT_SCHEMA_VERSION,
    consent_version: TRACE_CONSENT_VERSION,
    trace_id: params.traceId || generateUuidV4(),
    prompt: params.prompt.trim(),
    prompt_id: meta.prompt_id,
    ...(meta.visual_brief ? { visual_brief: meta.visual_brief } : {}),
    prompt_bucket: meta.bucket,
    canvas_aspect: params.canvasAspect || '1:1',
    bg,
    strokes: cleanStrokes,
    flags: {
      has_eraser: hasEraser,
      has_flood_fill: hasFloodFill
    },
    meta: {
      source: 'human_play',
      complexity: complexityMap[meta.bucket],
      detail_intent: 'standard'
    },
    eval_signals: {
      stroke_count: strokeCount,
      ...(params.evalSignals || {}),
      ...(sanitizedGuesses ? { player_guesses: sanitizedGuesses } : {})
    }
  };
}

/**
 * Extracts strictly opted-in human drawings and clean human-validated eval signals
 * from a finished Sketch round (CHAIN_REVEAL):
 * - Captures ONLY drawings by non-bot humans with `traceConsent === true`, paired
 *   with the exact prompt or caption they drew from (works in chain & single-round modes).
 * - Excludes ALL Local AI and Chaos bot drawings, captions, bluffs, and votes.
 * - Includes human captions & human guesses/bluffs on human drawings.
 * - Includes a Gemini guess/bluff ONLY in single-round (`doodle_lie`) AND ONLY if
 *   at least one human player voted for that Gemini option as the true prompt.
 * - Counts ONLY human votes toward `truth_votes`, `total_votes`, and `guess_correct`,
 *   and only when the drawing's prompt matches `chain.originPrompt` (no drifted chain votes).
 */
export function collectConsentedChainTraces(
  sketchState: SketchGameState,
  players: Player[],
  roomCollectTraces = false
): Array<{ dedupeKey: string; record: HumanTraceRecord }> {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const results: Array<{ dedupeKey: string; record: HumanTraceRecord }> = [];

  sketchState.chains.forEach((chain) => {
    const humanVotes = Object.entries(chain.votes).filter(([voterId]) => {
      const voter = playerMap.get(voterId);
      return !!voter && !voter.isBot;
    });
    const humanTotalVotes = humanVotes.length;
    const humanTruthVotes = humanVotes.filter(([, optId]) => optId === '__truth__').length;
    const humanVotedOptionIds = new Set(humanVotes.map(([, optId]) => optId));

    const wasVotedByHuman = (authorId: string): boolean => {
      for (const opt of chain.voteOptions) {
        if (!humanVotedOptionIds.has(opt.id)) continue;
        if (opt.authorId === authorId || opt.mergedAuthorIds?.includes(authorId)) {
          return true;
        }
      }
      return false;
    };

    const lastDrawIndex = (() => {
      for (let i = chain.entries.length - 1; i >= 0; i--) {
        if (chain.entries[i].kind === 'draw') return i;
      }
      return -1;
    })();

    chain.entries.forEach((entry, idx) => {
      if (entry.kind !== 'draw') return;
      const author = playerMap.get(entry.authorId);
      // Strict consent check: never bots, always honor individual opt-out
      const allowed = !!author && !author.isBot && !author.traceOptOut && (roomCollectTraces || !!author.traceConsent);
      if (!allowed) return;

      const prev = idx > 0 ? chain.entries[idx - 1] : null;
      const promptText =
        prev && (prev.kind === 'prompt' || prev.kind === 'caption')
          ? prev.text
          : chain.originPrompt;

      const guesses: PlayerGuessEntry[] = [];

      // Human chain caption directly following this human drawing
      const next = chain.entries[idx + 1];
      if (next && next.kind === 'caption' && next.text.trim()) {
        const captionAuthor = playerMap.get(next.authorId);
        if (captionAuthor && !captionAuthor.isBot) {
          guesses.push({
            text: next.text.trim().slice(0, 80),
            was_correct: areCaptionsTooSimilar(next.text, promptText),
            round_stage: 'caption',
            author_kind: 'human'
          });
        }
      }

      // Finale guesses/bluffs on the final drawing
      const isFinalDrawing = idx === lastDrawIndex;
      if (isFinalDrawing) {
        Object.entries(chain.bluffs).forEach(([blufferId, rawText]) => {
          const text = rawText.trim();
          if (!text) return;
          const bluffer = playerMap.get(blufferId);
          if (!bluffer) return;

          if (!bluffer.isBot) {
            guesses.push({
              text: text.slice(0, 80),
              was_correct: areCaptionsTooSimilar(text, promptText),
              round_stage: 'guess',
              author_kind: 'human'
            });
          } else if (
            sketchState.mode === 'doodle_lie' &&
            bluffer.botType === 'gemini' &&
            wasVotedByHuman(blufferId)
          ) {
            // Gemini guess admitted ONLY in single-round mode AND only if a human picked it
            guesses.push({
              text: text.slice(0, 80),
              was_correct: areCaptionsTooSimilar(text, promptText),
              round_stage: 'guess',
              author_kind: 'gemini_human_voted'
            });
          }
        });
      }

      // Only attach finale truth-vote accuracy when votes directly evaluate this drawing's prompt
      const votesMatchPrompt =
        isFinalDrawing &&
        humanTotalVotes > 0 &&
        (sketchState.mode === 'doodle_lie' || promptText === chain.originPrompt);

      const record = buildHumanTraceRecord({
        prompt: promptText,
        strokes: entry.strokes,
        canvasAspect: '1:1',
        evalSignals: {
          player_guesses: guesses.length > 0 ? guesses : undefined,
          ...(votesMatchPrompt
            ? {
                guess_correct: humanTruthVotes > 0,
                truth_votes: humanTruthVotes,
                total_votes: humanTotalVotes
              }
            : {})
        }
      });

      results.push({
        dedupeKey: `${sketchState.roundNumber}:${chain.id}:${idx}`,
        record
      });
    });
  });

  return results;
}

export function getRoomCollectTraces(): boolean {
  try {
    return localStorage.getItem(APP_PROTOCOL.storageKeys.roomCollectTraces) === 'true';
  } catch {
    return false;
  }
}

export function setRoomCollectTraces(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(APP_PROTOCOL.storageKeys.roomCollectTraces, 'true');
    } else {
      localStorage.removeItem(APP_PROTOCOL.storageKeys.roomCollectTraces);
    }
  } catch {
    // Ignore privacy mode / storage errors
  }
}

export function getTraceConsent(): boolean {
  try {
    return localStorage.getItem(APP_PROTOCOL.storageKeys.traceConsent) === 'true';
  } catch {
    return false;
  }
}

export function setTraceConsent(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(APP_PROTOCOL.storageKeys.traceConsent, 'true');
    } else {
      localStorage.removeItem(APP_PROTOCOL.storageKeys.traceConsent);
    }
  } catch {
    // Ignore privacy mode / storage errors
  }
}

export function loadLocalTraces(): HumanTraceRecord[] {
  try {
    const raw = localStorage.getItem(APP_PROTOCOL.storageKeys.humanTraces);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HumanTraceRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalTrace(record: HumanTraceRecord): void {
  try {
    const existing = loadLocalTraces();
    const deduped = existing.filter((r) => r.trace_id !== record.trace_id);
    const next = [...deduped, record].slice(-MAX_LOCAL_TRACES);
    localStorage.setItem(APP_PROTOCOL.storageKeys.humanTraces, JSON.stringify(next));
  } catch {
    // Fail-safe: never disrupt gameplay if localStorage is full
  }
}

export function updateLocalTraceEval(
  traceId: string,
  evalSignals: Partial<HumanTraceEvalSignals>
): void {
  try {
    const existing = loadLocalTraces();
    let changed = false;
    const next = existing.map((r) => {
      if (r.trace_id !== traceId) return r;
      changed = true;
      return {
        ...r,
        eval_signals: {
          ...(r.eval_signals || {}),
          ...evalSignals
        }
      };
    });
    if (changed) {
      localStorage.setItem(APP_PROTOCOL.storageKeys.humanTraces, JSON.stringify(next));
    }
  } catch {
    // Fail-safe
  }
}

export function clearLocalTraces(): void {
  try {
    localStorage.removeItem(APP_PROTOCOL.storageKeys.humanTraces);
  } catch {
    // Ignore
  }
}

export function formatTracesAsJsonl(records: HumanTraceRecord[]): string {
  return records.map((r) => JSON.stringify(r)).join('\n') + (records.length > 0 ? '\n' : '');
}

export async function exportTracesJsonl(records: HumanTraceRecord[]): Promise<'shared' | 'downloaded' | 'empty'> {
  if (records.length === 0) return 'empty';
  const jsonl = formatTracesAsJsonl(records);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `doodle-traces-${stamp}.jsonl`;

  // On mobile devices supporting Web Share with files, let players share in 2 taps
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const file = new File([jsonl], filename, { type: 'application/x-ndjson' });
      const navAny = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
      if (!navAny.canShare || navAny.canShare({ files: [file] })) {
        await navigator.share({
          title: `Doodle Traces (${records.length})`,
          files: [file]
        });
        return 'shared';
      }
    } catch {
      // User cancelled share or browser rejected file share — fall through to direct download
    }
  }

  const blob = new Blob([jsonl], { type: 'application/x-ndjson' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'downloaded';
}
