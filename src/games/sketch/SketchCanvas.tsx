import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import { Eraser, Pen, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { SketchStroke } from '../../types/sketch';

export const SKETCH_PAPER_BG = '#fffdf8';

export const SKETCH_INK_COLORS = [
  { hex: '#1f2022', label: 'Ink Black' },
  { hex: '#c83e2b', label: 'Vermilion' },
  { hex: '#2b5b6c', label: 'Deep Teal' },
  { hex: '#d9a441', label: 'Mustard' },
  { hex: '#2e6f56', label: 'Forest' },
  { hex: '#c96a42', label: 'Terracotta' },
  { hex: '#6c4d82', label: 'Plum' }
];

export const SKETCH_BRUSH_SIZES = [
  { width: 0.008, label: 'Fine', dot: 6 },
  { width: 0.016, label: 'Med', dot: 11 },
  { width: 0.03, label: 'Bold', dot: 16 }
];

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

function renderStrokes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  strokes: SketchStroke[],
  maxPoints?: number
) {
  ctx.fillStyle = SKETCH_PAPER_BG;
  ctx.fillRect(0, 0, w, h);

  // Faint drafting grid guides inside the paper
  ctx.save();
  ctx.strokeStyle = 'rgba(43, 91, 108, 0.06)';
  ctx.lineWidth = 1;
  const step = Math.max(24, w / 12);
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();

  let drawn = 0;
  for (const stroke of strokes) {
    if (!stroke.pts || stroke.pts.length === 0) continue;
    const available =
      maxPoints === undefined ? stroke.pts.length : Math.min(stroke.pts.length, maxPoints - drawn);
    if (available <= 0) break;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.isEraser ? SKETCH_PAPER_BG : stroke.color;
    ctx.fillStyle = stroke.isEraser ? SKETCH_PAPER_BG : stroke.color;
    const lineW = Math.max(1.5, stroke.width * w);
    ctx.lineWidth = stroke.isEraser ? lineW * 2.1 : lineW;

    if (available === 1) {
      const [px, py] = stroke.pts[0];
      ctx.beginPath();
      ctx.arc(px * w, py * h, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(stroke.pts[0][0] * w, stroke.pts[0][1] * h);
      for (let i = 1; i < available; i++) {
        ctx.lineTo(stroke.pts[i][0] * w, stroke.pts[i][1] * h);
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
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  renderStrokes(ctx, canvas.width, canvas.height, strokes);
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
    const [isEraser, setIsEraser] = useState<boolean>(false);
    const [replayTick, setReplayTick] = useState<number>(0);

    useImperativeHandle(ref, () => ({
      exportWebP: (maxDim = 512, quality = 0.72) => {
        return renderStrokesToWebP(strokes, maxDim, quality);
      }
    }));

    const redraw = (extra?: SketchStroke | null, maxPts?: number) => {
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

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const list = extra ? [...strokes, extra] : strokes;
      renderStrokes(ctx, rect.width, rect.height, list, maxPts);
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
      const totalPts = strokes.reduce((sum, s) => sum + s.pts.length, 0);
      if (totalPts === 0) {
        redraw();
        return;
      }

      let rafId = 0;
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / replayDurationMs);
        const maxPts = Math.max(1, Math.ceil(totalPts * progress));
        redraw(null, maxPts);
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
      e.currentTarget.setPointerCapture(e.pointerId);
      const pt = getNormalizedPoint(e);
      if (!pt) return;

      isDrawingRef.current = true;
      const stroke: SketchStroke = {
        color: isEraser ? SKETCH_PAPER_BG : color,
        width: brushWidth,
        pts: [pt],
        ...(isEraser ? { isEraser: true } : {})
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

    return (
      <div className={`w-full flex flex-col gap-2.5 ${className}`}>
        {/* Canvas frame styled like a clamped sketchpad sheet */}
        <div className="relative w-full aspect-[4/3] bg-[#fffdf8] border-[3px] border-[#1f2022] rounded-lg shadow-[5px_5px_0_#1f2022] overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={`w-full h-full block touch-none ${readOnly ? 'cursor-default' : 'cursor-crosshair'}`}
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
          <div className="card-print bg-[#faf6ec] px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
            {/* Ink Palette */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {SKETCH_INK_COLORS.map((swatch) => {
                const active = !isEraser && color === swatch.hex;
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => {
                      setColor(swatch.hex);
                      setIsEraser(false);
                    }}
                    aria-label={swatch.label}
                    title={swatch.label}
                    className={`w-7 h-7 rounded-full border-2 border-[#1f2022] transition ${
                      active
                        ? 'scale-110 shadow-[2px_2px_0_#1f2022] ring-2 ring-[#d9a441] ring-offset-1 ring-offset-[#faf6ec]'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
            </div>

            {/* Brush Sizes & Tools */}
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

              {/* Pen / Eraser */}
              <button
                type="button"
                onClick={() => setIsEraser(false)}
                className={`px-2 py-1.5 rounded border-2 font-mono text-[11px] font-bold flex items-center gap-1 transition ${
                  !isEraser
                    ? 'bg-[#2b5b6c] text-[#faf6ec] border-[#1f2022]'
                    : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
                }`}
                title="Pen tool"
              >
                <Pen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pen</span>
              </button>

              <button
                type="button"
                onClick={() => setIsEraser(true)}
                className={`px-2 py-1.5 rounded border-2 font-mono text-[11px] font-bold flex items-center gap-1 transition ${
                  isEraser
                    ? 'bg-[#c96a42] text-[#faf6ec] border-[#1f2022]'
                    : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
                }`}
                title="Eraser tool"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Erase</span>
              </button>

              {/* Undo & Clear */}
              <button
                type="button"
                onClick={handleUndo}
                disabled={strokes.length === 0}
                className="btn-stamp bg-[#ede5d4] text-[#1f2022] px-2 py-1.5 text-[11px] flex items-center gap-1"
                title="Undo last stroke"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Undo</span>
              </button>

              <button
                type="button"
                onClick={handleClear}
                disabled={strokes.length === 0}
                className="btn-stamp bg-[#fceae7] text-[#8d2416] px-2 py-1.5 text-[11px] flex items-center gap-1"
                title="Clear canvas"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
);

SketchCanvas.displayName = 'SketchCanvas';
