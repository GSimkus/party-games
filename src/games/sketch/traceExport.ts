import { APP_PROTOCOL } from '../../config/brand';
import { SketchStroke } from '../../types/sketch';
import { getActiveBgColor, SKETCH_PAPER_BG } from './SketchCanvas';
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
}

export interface HumanTraceEvalSignals {
  guess_correct?: boolean | null;
  player_guesses?: Array<string | PlayerGuessEntry>;
  draw_duration_ms?: number;
  stroke_count?: number;
  truth_votes?: number;
  total_votes?: number;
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
        ...(g.round_stage ? { round_stage: g.round_stage } : {})
      };
    })
    .filter((g): g is string | PlayerGuessEntry => g !== null);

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
    eval_signals: {
      stroke_count: strokeCount,
      ...(params.evalSignals || {}),
      ...(sanitizedGuesses ? { player_guesses: sanitizedGuesses } : {})
    }
  };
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
