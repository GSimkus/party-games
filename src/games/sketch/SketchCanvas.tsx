import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import { Eraser, PaintBucket, Pen, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { SketchStroke } from '../../types/sketch';
import { floodFillCanvas } from './floodFill';

export const SKETCH_PAPER_BG = '#fffdf8';

export const SKETCH_INK_COLORS = [
  { hex: '#1f2022', label: 'Ink Black' },
  { hex: '#ffffff', label: 'White' },
  { hex: '#7d7564', label: 'Warm Gray' },
  { hex: '#c83e2b', label: 'Vermilion' },
  { hex: '#e07a9a', label: 'Pink' },
  { hex: '#c96a42', label: 'Terracotta' },
  { hex: '#d9a441', label: 'Mustard' },
  { hex: '#f2d64b', label: 'Yellow' },
  { hex: '#2e6f56', label: 'Forest' },
  { hex: '#5aa6c8', label: 'Sky Blue' },
  { hex: '#2b5b6c', label: 'Deep Teal' },
  { hex: '#6c4d82', label: 'Plum' }
];

export const SKETCH_BG_COLORS = [
  { hex: '#fffdf8', label: 'Cream Paper' },
  { hex: '#ffffff', label: 'Pure White' },
  { hex: '#f3e7ce', label: 'Parchment' },
  { hex: '#dfeff5', label: 'Sky Tint' },
  { hex: '#e1f0e6', label: 'Sage Tint' },
  { hex: '#1f2428', label: 'Night Ink' }
];

export const SKETCH_BRUSH_SIZES = [
  { width: 0.008, label: 'Fine', dot: 6 },
  { width: 0.016, label: 'Med', dot: 11 },
  { width: 0.03, label: 'Bold', dot: 16 }
];

type SketchTool = 'pen' | 'fill' | 'eraser';

export interface SketchCanvasHandle {
  exportWebP: (maxDim?: number, quality?: number) => string;
}

interface SketchCanvasProps {
  strokes: SketchStroke[];
  onChange?: (next: SketchStroke[]) => void;
  readOnly?: boolean;
  replay?: boolean;
  replayDurationMs?: number;
  className?: string;
}

const MIN_POINT_DIST = 0.006;

export function getActiveBgColor(strokes: SketchStroke[]): string {
  for (let i = strokes.length - 1; i >= 0; i--) {
    if (strokes[i].kind === 'bg' && strokes[i].color) {
      return strokes[i].color;
    }
  }
  return SKETCH_PAPER_BG;
}

function getEffectiveItemWeight(s: SketchStroke): number {
  if (s.kind === 'bg') return 1;
  if (s.kind === 'fill') return 3;
  return Math.max(1, s.pts.length);
}

function renderStrokes(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  bufferW: number,
  bufferH: number,
  strokes: SketchStroke[],
  maxSteps?: number
) {
  let currentBg = SKETCH_PAPER_BG;

  // Fill initial paper background (apply leading bg if present)
  ctx.fillStyle = currentBg;
  ctx.fillRect(0, 0, cssW, cssH);

  let drawn = 0;
  for (const item of strokes) {
    const kind = item.kind || 'stroke';
    const weight = getEffectiveItemWeight(item);

    if (maxSteps !== undefined && drawn >= maxSteps) break;

    if (kind === 'bg') {
      currentBg = item.color || SKETCH_PAPER_BG;
      ctx.fillStyle = currentBg;
      ctx.fillRect(0, 0, cssW, cssH);
      drawn += weight;
      continue;
    }

    if (kind === 'fill' && item.fillPt) {
      floodFillCanvas(ctx, bufferW, bufferH, item.fillPt[0], item.fillPt[1], item.color, 36);
      drawn += weight;
      continue;
    }

    if (!item.pts || item.pts.length === 0) continue;
    const available =
      maxSteps === undefined ? item.pts.length : Math.min(item.pts.length, maxSteps - drawn);
    if (available <= 0) break;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const strokeColor = item.isEraser ? currentBg : item.color;
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = strokeColor;
    const lineW = Math.max(1.5, item.width * cssW);
    ctx.lineWidth = item.isEraser ? lineW * 2.1 : lineW;

    if (available === 1) {
      const [px, py] = item.pts[0];
      ctx.beginPath();
      ctx.arc(px * cssW, py * cssH, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(item.pts[0][0] * cssW, item.pts[0][1] * cssH);
      for (let i = 1; i < available; i++) {
        ctx.lineTo(item.pts[i][0] * cssW, item.pts[i][1] * cssH);
      }
      ctx.stroke();
    }
    ctx.restore();

    drawn += available;
  }
}

export function renderStrokesToWebP(
  strokes: SketchStroke[],
  size = 512,
  quality = 0.72
): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = Math.round(size * 0.75);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';
  renderStrokes(ctx, canvas.width, canvas.height, canvas.width, canvas.height, strokes);
  try {
    return canvas.toDataURL('image/webp', quality);
  } catch {
    return canvas.toDataURL('image/png');
  }
}

export const SketchCanvas = forwardRef<SketchCanvasHandle, SketchCanvasProps>(
  (
    {
      strokes,
      onChange,
      readOnly = false,
      replay = false,
      replayDurationMs = 1800,
      className = ''
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeStrokeRef = useRef<SketchStroke | null>(null);
    const isDrawingRef = useRef<boolean>(false);

    const [color, setColor] = useState<string>(SKETCH_INK_COLORS[0].hex);
    const [brushWidth, setBrushWidth] = useState<number>(SKETCH_BRUSH_SIZES[1].width);
    const [tool, setTool] = useState<SketchTool>('pen');
    const [replayTick, setReplayTick] = useState<number>(0);

    const activeBg = getActiveBgColor(strokes);

    useImperativeHandle(ref, () => ({
      exportWebP: (maxDim = 512, quality = 0.72) => {
        return renderStrokesToWebP(strokes, maxDim, quality);
      }
    }));

    const redraw = (extra?: SketchStroke | null, maxSteps?: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const list = extra ? [...strokes, extra] : strokes;
      renderStrokes(ctx, rect.width, rect.height, targetW, targetH, list, maxSteps);
      ctx.restore();
    };

    // Normal reactive render (when not animating replay)
    useEffect(() => {
      if (replay) return;
      redraw();
      const handleResize = () => redraw();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }, [strokes, replay]);

    // Animated stroke-by-stroke replay
    useEffect(() => {
      if (!replay) return;
      const totalSteps = strokes.reduce((sum, s) => sum + getEffectiveItemWeight(s), 0);
      if (totalSteps === 0) {
        redraw();
        return;
      }

      let rafId = 0;
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / replayDurationMs);
        const maxSteps = Math.max(1, Math.ceil(totalSteps * progress));
        redraw(null, maxSteps);
        if (progress < 1) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
      return () => cancelAnimationFrame(rafId);
    }, [strokes, replay, replayDurationMs, replayTick]);

    const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      return [Number(x.toFixed(4)), Number(y.toFixed(4))];
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (readOnly || !onChange) return;
      e.preventDefault();
      const pt = getNormalizedPoint(e);
      if (!pt) return;

      if (tool === 'fill') {
        const fillAction: SketchStroke = {
          kind: 'fill',
          color,
          width: 0,
          pts: [],
          fillPt: pt
        };
        onChange([...strokes, fillAction]);
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      const stroke: SketchStroke = {
        kind: 'stroke',
        color: tool === 'eraser' ? activeBg : color,
        width: brushWidth,
        pts: [pt],
        ...(tool === 'eraser' ? { isEraser: true } : {})
      };
      activeStrokeRef.current = stroke;
      redraw(stroke);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current || !activeStrokeRef.current || readOnly) return;
      e.preventDefault();
      const pt = getNormalizedPoint(e);
      if (!pt) return;

      const pts = activeStrokeRef.current.pts;
      const last = pts[pts.length - 1];
      const dx = pt[0] - last[0];
      const dy = pt[1] - last[1];
      if (Math.hypot(dx, dy) < MIN_POINT_DIST) return;

      pts.push(pt);
      redraw(activeStrokeRef.current);
    };

    const finishStroke = () => {
      if (!isDrawingRef.current || !activeStrokeRef.current) return;
      isDrawingRef.current = false;
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (onChange) {
        onChange([...strokes, finished]);
      }
    };

    const handleUndo = () => {
      if (readOnly || !onChange || strokes.length === 0) return;
      onChange(strokes.slice(0, -1));
    };

    const handleClear = () => {
      if (readOnly || !onChange || strokes.length === 0) return;
      onChange([]);
    };

    const handleBgChange = (bgHex: string) => {
      if (readOnly || !onChange) return;
      onChange([...strokes, { kind: 'bg', color: bgHex, width: 0, pts: [] }]);
    };

    return (
      <div className={`w-full flex flex-col gap-2.5 ${className}`}>
        {/* Canvas frame styled like a clamped sketchpad sheet */}
        <div
          className="relative w-full aspect-[4/3] border-[3px] border-[#1f2022] rounded-lg shadow-[5px_5px_0_#1f2022] overflow-hidden"
          style={{ backgroundColor: activeBg }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={`w-full h-full block touch-none ${
              readOnly
                ? 'cursor-default'
                : tool === 'fill'
                ? 'cursor-cell'
                : 'cursor-crosshair'
            }`}
            style={{ touchAction: 'none' }}
          />
          {readOnly && replay && strokes.length > 0 && (
            <button
              type="button"
              onClick={() => setReplayTick((t) => t + 1)}
              className="absolute bottom-2 right-2 btn-stamp bg-[#faf6ec] text-[#1f2022] px-2.5 py-1 text-[11px] flex items-center gap-1"
              title="Replay drawing animation"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={2.5} />
              <span>Replay</span>
            </button>
          )}
        </div>

        {/* Drawing Toolbar */}
        {!readOnly && (
          <div className="card-print bg-[#faf6ec] px-3 py-2.5 flex flex-col gap-2.5">
            {/* Row 1: Expanded Ink Palette + Canvas BG */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {SKETCH_INK_COLORS.map((swatch) => {
                  const active = tool !== 'eraser' && color === swatch.hex;
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => {
                        setColor(swatch.hex);
                        if (tool === 'eraser') setTool('pen');
                      }}
                      aria-label={swatch.label}
                      title={swatch.label}
                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#1f2022] transition ${
                        active
                          ? 'scale-110 shadow-[2px_2px_0_#1f2022] ring-2 ring-[#d9a441] ring-offset-1 ring-offset-[#faf6ec]'
                          : 'opacity-90 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-1 border-l border-dashed border-[#b8ae99] pl-2.5">
                <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#5b564b] mr-0.5">
                  BG
                </span>
                {SKETCH_BG_COLORS.map((bg) => {
                  const active = activeBg.toLowerCase() === bg.hex.toLowerCase();
                  return (
                    <button
                      key={bg.hex}
                      type="button"
                      onClick={() => handleBgChange(bg.hex)}
                      title={`Background: ${bg.label}`}
                      aria-label={`Background: ${bg.label}`}
                      className={`w-5 h-5 rounded border-[1.5px] border-[#1f2022] transition ${
                        active ? 'ring-2 ring-[#2b5b6c] ring-offset-1 ring-offset-[#faf6ec] scale-110' : 'opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: bg.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Row 2: Brush Sizes, Pen/Fill/Erase, Undo/Clear */}
            <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-dashed border-[#d6ccb6]">
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Pen sizes */}
                <div className="flex items-center gap-1 border-r border-dashed border-[#b8ae99] pr-2">
                  {SKETCH_BRUSH_SIZES.map((s) => {
                    const active = brushWidth === s.width;
                    return (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setBrushWidth(s.width)}
                        title={`${s.label} size`}
                        aria-label={`${s.label} size`}
                        className={`w-8 h-8 rounded border-2 flex items-center justify-center transition ${
                          active
                            ? 'bg-[#1f2022] border-[#1f2022] text-[#faf6ec]'
                            : 'bg-[#ede5d4] border-[#b8ae99] text-[#1f2022] hover:border-[#1f2022]'
                        }`}
                      >
                        <span
                          className="rounded-full bg-current block"
                          style={{ width: s.dot, height: s.dot }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Pen / Fill / Eraser */}
                <button
                  type="button"
                  onClick={() => setTool('pen')}
                  className={`px-2 py-1.5 rounded border-2 font-mono text-[11px] font-bold flex items-center gap-1 transition ${
                    tool === 'pen'
                      ? 'bg-[#2b5b6c] text-[#faf6ec] border-[#1f2022]'
                      : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
                  }`}
                  title="Pen tool"
                >
                  <Pen className="w-3.5 h-3.5" />
                  <span>Pen</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTool('fill')}
                  className={`px-2 py-1.5 rounded border-2 font-mono text-[11px] font-bold flex items-center gap-1 transition ${
                    tool === 'fill'
                      ? 'bg-[#d9a441] text-[#1f2022] border-[#1f2022]'
                      : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
                  }`}
                  title="Bucket flood-fill tool"
                >
                  <PaintBucket className="w-3.5 h-3.5" />
                  <span>Fill</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTool('eraser')}
                  className={`px-2 py-1.5 rounded border-2 font-mono text-[11px] font-bold flex items-center gap-1 transition ${
                    tool === 'eraser'
                      ? 'bg-[#c96a42] text-[#faf6ec] border-[#1f2022]'
                      : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
                  }`}
                  title="Eraser tool"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Erase</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={strokes.length === 0}
                  className="btn-stamp bg-[#ede5d4] text-[#1f2022] px-2.5 py-1.5 text-[11px] flex items-center gap-1"
                  title="Undo last action"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  disabled={strokes.length === 0}
                  className="btn-stamp bg-[#fceae7] text-[#8d2416] px-2.5 py-1.5 text-[11px] flex items-center gap-1"
                  title="Clear canvas"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

SketchCanvas.displayName = 'SketchCanvas';
