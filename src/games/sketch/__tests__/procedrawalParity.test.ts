import { describe, it, expect } from 'vitest';
import { compileShapePrimitive } from '../shapePrimitives';
import { SKETCH_INK_COLORS, SKETCH_PAPER_BG } from '../SketchCanvas';
import { dealUniquePrompts, getPromptMetadata } from '../sketchPrompts';
import {
  buildHumanTraceRecord,
  collectConsentedChainTraces,
  formatTracesAsJsonl,
  PlayerGuessEntry,
  TRACE_PALETTE_VERSION,
  TRACE_SCHEMA_VERSION
} from '../traceExport';
import { SketchGameState, SketchStroke } from '../../../types/sketch';
import { Player } from '../../../types/network';

// Golden parity fixture from docs/handback-party-games-parity.md Section 4.2
const GOLDEN_SMILING_SUN_SQUARE: SketchStroke[] = [
  { kind: 'bg', color: '#fffdf8', width: 0, pts: [] },
  {
    kind: 'fill_poly',
    color: '#f2d64b',
    width: 0,
    pts: [
      [0.5039, 0.189],
      [0.7244, 0.2835],
      [0.8189, 0.5039],
      [0.7244, 0.7244],
      [0.5039, 0.8189],
      [0.2835, 0.7244],
      [0.189, 0.5039],
      [0.2835, 0.2835]
    ]
  },
  {
    kind: 'stroke',
    color: '#1f2022',
    width: 0.03,
    pts: [
      [0.5039, 0.189],
      [0.7244, 0.2835],
      [0.8189, 0.5039],
      [0.7244, 0.7244],
      [0.5039, 0.8189],
      [0.2835, 0.7244],
      [0.189, 0.5039],
      [0.2835, 0.2835],
      [0.5039, 0.189]
    ]
  },
  { kind: 'stroke', color: '#1f2022', width: 0.03, pts: [[0.3937, 0.4409]] },
  { kind: 'stroke', color: '#1f2022', width: 0.03, pts: [[0.6142, 0.4409]] },
  {
    kind: 'stroke',
    color: '#1f2022',
    width: 0.016,
    pts: [
      [0.3622, 0.5669],
      [0.4409, 0.6457],
      [0.5669, 0.6457],
      [0.6457, 0.5669]
    ]
  },
  {
    kind: 'stroke',
    color: '#e07a9a',
    width: 0.008,
    pts: [
      [0.315, 0.5197],
      [0.3622, 0.5197]
    ]
  },
  {
    kind: 'stroke',
    color: '#e07a9a',
    width: 0.008,
    pts: [
      [0.6457, 0.5197],
      [0.6929, 0.5197]
    ]
  }
];

describe('Procedrawal v1 Parity Contract', () => {
  it('matches the exact v1-16color palette order and default paper bg', () => {
    expect(SKETCH_PAPER_BG).toBe('#fffdf8');
    expect(SKETCH_INK_COLORS.map((c) => c.hex)).toEqual([
      '#1f2022',
      '#ffffff',
      '#7d7564',
      '#6b4423',
      '#e8be9e',
      '#c83e2b',
      '#e07a9a',
      '#e87d2d',
      '#c96a42',
      '#d9a441',
      '#f2d64b',
      '#5ca94f',
      '#2e6f56',
      '#5aa6c8',
      '#2b5b6c',
      '#6c4d82'
    ]);
  });

  it('compiles filled shape primitives to fill_poly BEFORE stroke outline', () => {
    const circle = compileShapePrimitive({
      shape: 'circle',
      cx: 50,
      cy: 50,
      r: 20,
      stroke: '#1f2022',
      fill: '#f2d64b'
    });
    expect(circle).toHaveLength(2);
    expect(circle[0].kind).toBe('fill_poly');
    expect(circle[0].color).toBe('#f2d64b');
    expect(circle[0].pts.length).toBeGreaterThanOrEqual(8);
    expect(circle[1].kind).toBe('stroke');
    expect(circle[1].color).toBe('#1f2022');

    const rect = compileShapePrimitive({
      shape: 'rect',
      x: 20,
      y: 20,
      w: 40,
      h: 30,
      stroke: '#1f2022',
      fill: '#c83e2b'
    });
    expect(rect[0].kind).toBe('fill_poly');
    expect(rect[0].pts).toHaveLength(4);
    expect(rect[1].kind).toBe('stroke');
  });

  it('builds PII-free HumanTraceRecord v1 JSONL with clamping, 4-decimal rounding & flags', () => {
    const rawStrokes: SketchStroke[] = [
      ...GOLDEN_SMILING_SUN_SQUARE,
      { kind: 'fill', color: '#5aa6c8', width: 0, pts: [], fillPt: [-0.05, 1.04] },
      {
        kind: 'stroke',
        color: '#fffdf8',
        width: 0.016,
        isEraser: true,
        pts: [
          [0.1234567, 0.9876543],
          [1.2, -0.1]
        ]
      }
    ];

    const record = buildHumanTraceRecord({
      prompt: 'Smiling sun',
      strokes: rawStrokes,
      canvasAspect: '1:1',
      evalSignals: {
        guess_correct: true,
        truth_votes: 3,
        total_votes: 4,
        player_guesses: ['Happy sun', 'Smiling moon'],
        draw_duration_ms: 14200
      }
    });

    expect(record.schema_version).toBe(TRACE_SCHEMA_VERSION);
    expect(record.palette_version).toBe(TRACE_PALETTE_VERSION);
    expect(record.canvas_aspect).toBe('1:1');
    expect(record.bg).toBe('#fffdf8');
    expect(record.flags).toEqual({ has_eraser: true, has_flood_fill: true });
    expect(record.meta).toEqual({
      source: 'human_play',
      complexity: 'single',
      detail_intent: 'standard'
    });
    expect(record.eval_signals?.guess_correct).toBe(true);
    expect(record.eval_signals?.truth_votes).toBe(3);
    expect(record.eval_signals?.total_votes).toBe(4);

    // Coordinates clamped to [0, 1] and rounded to 4 decimal places
    const fillOp = record.strokes.find((s) => s.kind === 'fill')!;
    expect(fillOp.fillPt).toEqual([0, 1]);
    const eraserOp = record.strokes.find((s) => s.isEraser)!;
    expect(eraserOp.pts).toEqual([
      [0.1235, 0.9877],
      [1, 0]
    ]);

    // Valid single-line JSONL with no PII keys
    const jsonl = formatTracesAsJsonl([record]);
    const parsed = JSON.parse(jsonl.trim());
    expect(parsed.trace_id).toBeTruthy();
    expect(parsed.playerName).toBeUndefined();
    expect(parsed.roomCode).toBeUndefined();
  });

  it('filters Sketch decks by category and resolves dual-surface visual_brief metadata', () => {
    const easyOnly = dealUniquePrompts(6, [], ['easy']);
    expect(easyOnly).toHaveLength(6);
    expect(easyOnly.every((p) => p.category === 'easy')).toBe(true);

    const zanyMeta = getPromptMetadata("My dad can't stop sneezing");
    expect(zanyMeta.visual_brief).toBe('man sneezing with flying tissues');
    expect(zanyMeta.bucket).toBe('action_scene');
  });

  it('filters traces to consented human drawings, human labels, and human-voted Gemini bluffs in doodle_lie only', () => {
    const players: Player[] = [
      { id: 'h1', name: 'Alice', avatar: '🦊', color: '#111', role: 'player', isHost: true, connected: true, traceConsent: true },
      { id: 'h2', name: 'Bob', avatar: '🐻', color: '#222', role: 'player', isHost: false, connected: true, traceConsent: false },
      { id: 'b-gem', name: 'Gem', avatar: '🤖', color: '#333', role: 'player', isHost: false, connected: true, isBot: true, botType: 'gemini' },
      { id: 'b-gem-unvoted', name: 'Gem2', avatar: '🤖', color: '#444', role: 'player', isHost: false, connected: true, isBot: true, botType: 'gemini' },
      { id: 'b-loc', name: 'Loc', avatar: '🧠', color: '#555', role: 'player', isHost: false, connected: true, isBot: true, botType: 'local' }
    ];

    const doodleLieState: SketchGameState = {
      mode: 'doodle_lie',
      phase: 'CHAIN_REVEAL',
      playerOrder: ['h1', 'h2', 'b-gem'],
      stepSchedule: ['draw'],
      currentStepIndex: 0,
      activeChainIndex: 0,
      stepSubmitted: {},
      scores: {},
      lastFinalePoints: {},
      roundNumber: 1,
      chains: [
        {
          id: 'c1',
          category: 'easy',
          originPrompt: 'Smiling sun',
          entries: [
            { kind: 'prompt', authorId: 'h1', text: 'Smiling sun' },
            { kind: 'draw', authorId: 'h1', strokes: GOLDEN_SMILING_SUN_SQUARE }
          ],
          bluffs: {
            h2: 'Happy orange',
            'b-gem': 'Cheerful star',
            'b-gem-unvoted': 'Yellow cookie',
            'b-loc': 'Local decoy noise'
          },
          decoyBluffs: [],
          voteOptions: [
            { id: '__truth__', text: 'Smiling sun', isTruth: true },
            { id: 'h2', text: 'Happy orange', authorId: 'h2', isTruth: false },
            { id: 'b-gem', text: 'Cheerful star', authorId: 'b-gem', isTruth: false },
            { id: 'b-gem-unvoted', text: 'Yellow cookie', authorId: 'b-gem-unvoted', isTruth: false },
            { id: 'b-loc', text: 'Local decoy noise', authorId: 'b-loc', isTruth: false }
          ],
          votes: {
            h2: 'b-gem', // human picked Gemini's bluff -> admits 'Cheerful star'
            'b-loc': '__truth__', // bot vote -> excluded from human truth_votes
            'b-gem': 'b-loc' // bot vote -> does NOT admit local bluff
          }
        },
        {
          // Non-consenting human & bot drawings must be skipped
          id: 'c2',
          category: 'easy',
          originPrompt: 'Penguin',
          entries: [
            { kind: 'prompt', authorId: 'b-gem', text: 'Penguin' },
            { kind: 'draw', authorId: 'b-gem', strokes: GOLDEN_SMILING_SUN_SQUARE },
            { kind: 'caption', authorId: 'h2', text: 'Bird' },
            { kind: 'draw', authorId: 'h2', strokes: GOLDEN_SMILING_SUN_SQUARE }
          ],
          bluffs: {},
          decoyBluffs: [],
          voteOptions: [],
          votes: {}
        }
      ]
    };

    const collected = collectConsentedChainTraces(doodleLieState, players);
    expect(collected).toHaveLength(1);
    const rec = collected[0].record;
    expect(rec.prompt).toBe('Smiling sun');
    expect(rec.eval_signals?.total_votes).toBe(1); // Only human h2 counted
    expect(rec.eval_signals?.truth_votes).toBe(0); // Bot b-loc's truth vote excluded
    expect(rec.eval_signals?.guess_correct).toBe(false);
    const guesses = (rec.eval_signals?.player_guesses || []) as PlayerGuessEntry[];
    expect(guesses.map((g) => g.text)).toEqual(['Happy orange', 'Cheerful star']);
    expect(guesses.map((g) => g.author_kind)).toEqual(['human', 'gemini_human_voted']);

    // Room-level capture admits h2 unless h2 explicitly opted out
    const roomCollected = collectConsentedChainTraces(doodleLieState, players, true);
    expect(roomCollected).toHaveLength(2); // h1 + h2 (still skips b-gem)

    const playersWithOptOut = players.map((p) =>
      p.id === 'h2' ? { ...p, traceOptOut: true } : p
    );
    const afterOptOut = collectConsentedChainTraces(doodleLieState, playersWithOptOut, true);
    expect(afterOptOut).toHaveLength(1);
    expect(afterOptOut[0].record.prompt).toBe('Smiling sun');
  });
});
