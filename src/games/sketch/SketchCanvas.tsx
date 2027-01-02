import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import { Eraser, PaintBucket, Pen, Pentagon, Trash2, Undo2 } from 'lucide-react';
import { SketchStroke } from '../../types/sketch';
import { floodFillCanvas } from './floodFill';
import { TrackedPointer, upsertActivePointer } from './pointerTracker';
import { audio } from '../../utils/audioService';

export const SKETCH_PAPER_BG = '#fffdf8';

export const SKETCH_INK_COLORS = [
  { hex: '#1f2022', label: 'Ink Black' },
  { hex: '#ffffff', label: 'White' },
  { hex: '#7d7564', label: 'Warm Gray' },
  { hex: '#6b4423', label: 'Brown' },
  { hex: '#e8be9e', label: 'Peach' },
  { hex: '#c83e2b', label: 'Vermilion' },
  { hex: '#e07a9a', label: 'Pink' },
  { hex: '#e87d2d', label: 'Orange' },
  { hex: '#c96a42', label: 'Terracotta' },
  { hex: '#d9a441', label: 'Mustard' },
  { hex: '#f2d64b', label: 'Yellow' },
  { hex: '#5ca94f', label: 'Grass Green' },
  { hex: '#2e6f56', label: 'Forest' },
  { hex: '#5aa6c8', label: 'Sky Blue' },
  { hex: '#2b5b6c', label: 'Deep Teal' },
  { hex: '#6c4d82', label: 'Plum' }
];

export const SKETCH_BRUSH_SIZES = [
  { width: 0.008, label: 'Fine', dot: 6 },
  { width: 0.016, label: 'Med', dot: 11 },
  { width: 0.03, label: 'Bold', dot: 16 }
];

type SketchTool = 'pen' | 'fill_poly' | 'fill' | 'eraser';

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

const MIN_POINT_DIST = 0.004;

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
  if (s.kind === 'fill' || s.kind === 'fill_poly') return 3;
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

    if (kind === 'fill_poly') {
      if (item.pts && item.pts.length >= 3) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(item.pts[0][0] * cssW, item.pts[0][1] * cssH);
        for (let i = 1; i < item.pts.length; i++) {
          ctx.lineTo(item.pts[i][0] * cssW, item.pts[i][1] * cssH);
        }
        ctx.closePath();
        ctx.fillStyle = item.color;
        ctx.fill();
        ctx.restore();
      }
      drawn += weight;
      continue;
    }

    if (kind === 'fill' && item.fillPt) {
      floodFillCanvas(
        ctx,
        bufferW,
        bufferH,
        item.fillPt[0],
        item.fillPt[1],
        item.color,
        36,
        [SKETCH_PAPER_BG, ...SKETCH_INK_COLORS.map((c) => c.hex)]
      );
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
  canvas.height = size;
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
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeStrokeRef = useRef<SketchStroke | null>(null);
    const isDrawingRef = useRef<boolean>(false);
    const activePointersRef = useRef<Map<number, TrackedPointer>>(new Map());
    const [isPinching, setIsPinching] = useState<boolean>(false);
    const pinchRef = useRef<{
      startDist: number;
      startScale: number;
      startMidX: number;
      startMidY: number;
      startOx: number;
      startOy: number;
    } | null>(null);

    const [color, setColor] = useState<string>(SKETCH_INK_COLORS[0].hex);
    const [brushWidth, setBrushWidth] = useState<number>(SKETCH_BRUSH_SIZES[1].width);
    const [tool, setTool] = useState<SketchTool>('pen');
    const [view, setView] = useState<{ scale: number; ox: number; oy: number }>({
      scale: 1,
      ox: 0,
      oy: 0
    });
    const viewRef = useRef(view);
    useEffect(() => {
      viewRef.current = view;
    }, [view]);

    const clampView = (scale: number, ox: number, oy: number) => {
      const vp = viewportRef.current;
      const s = Math.max(1, Math.min(4, scale));
      if (!vp || s <= 1.001) return { scale: 1, ox: 0, oy: 0 };
      const minX = vp.clientWidth * (1 - s);
      const minY = vp.clientHeight * (1 - s);
      return {
        scale: s,
        ox: Math.max(minX, Math.min(0, ox)),
        oy: Math.max(minY, Math.min(0, oy))
      };
    };

    const resetInteraction = () => {
      activePointersRef.current.clear();
      pinchRef.current = null;
      setIsPinching(false);
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        activeStrokeRef.current = null;
        redraw();
      }
    };

    const resetZoom = () => {
      resetInteraction();
      setView({ scale: 1, ox: 0, oy: 0 });
    };

    const activeBg = getActiveBgColor(strokes);
    // Stable fingerprint so P2P ROOM_UPDATE cloning identical strokes doesn't restart replay
    const firstItem = strokes[0];
    const lastItem = strokes[strokes.length - 1];
    const strokesKey = `${strokes.length}:${firstItem?.kind || ''}:${firstItem?.color || ''}:${
      firstItem?.pts?.[0]?.[0] ?? firstItem?.fillPt?.[0] ?? ''
    }:${lastItem?.kind || ''}:${lastItem?.color || ''}:${
      lastItem?.pts?.[lastItem.pts.length - 1]?.[0] ?? lastItem?.fillPt?.[0] ?? ''
    }`;

    useImperativeHandle(ref, () => ({
      exportWebP: (maxDim = 512, quality = 0.72) => {
        return renderStrokesToWebP(strokes, maxDim, quality);
      }
    }));

    const redraw = (extra?: SketchStroke | null, maxSteps?: number) => {
      const canvas = canvasRef.current;
      const viewport = viewportRef.current;
      if (!canvas) return;
      // Always size backing buffer from untransformed viewport so zooming never reallocates memory
      const rect = (viewport || canvas).getBoundingClientRect();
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
      const isLiveLassoPreview = !!extra && extra.kind === 'fill_poly';
      const list = extra && !isLiveLassoPreview ? [...strokes, extra] : strokes;
      renderStrokes(ctx, rect.width, rect.height, targetW, targetH, list, maxSteps);

      if (isLiveLassoPreview && extra.pts.length >= 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(extra.pts[0][0] * rect.width, extra.pts[0][1] * rect.height);
        for (let i = 1; i < extra.pts.length; i++) {
          ctx.lineTo(extra.pts[i][0] * rect.width, extra.pts[i][1] * rect.height);
        }
        ctx.closePath();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = extra.color;
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = extra.color;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    };

    // Normal reactive render (when not animating replay)
    useEffect(() => {
      if (replay) return;
      redraw();
      const handleResize = () => redraw();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }, [strokesKey, replay]);

    // Animated stroke-by-stroke replay (only restarts when the actual drawing changes)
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
    }, [strokesKey, replay, replayDurationMs]);

    // Scroll-wheel zoom toward cursor (desktop precision drawing)
    useEffect(() => {
      if (readOnly) return;
      const vp = viewportRef.current;
      if (!vp) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = vp.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const prev = viewRef.current;
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        const nextScale = Math.max(1, Math.min(4, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        const nextOx = cx - (cx - prev.ox) * ratio;
        const nextOy = cy - (cy - prev.oy) * ratio;
        setView(clampView(nextScale, nextOx, nextOy));
      };
      vp.addEventListener('wheel', onWheel, { passive: false });
      return () => vp.removeEventListener('wheel', onWheel);
    }, [readOnly]);

    // Global cleanup prevents zombie pointers when mobile OS gestures / app-switches swallow pointerup
    useEffect(() => {
      if (readOnly) return;
      const handleGlobalPointerEnd = (e: PointerEvent) => {
        if (!activePointersRef.current.has(e.pointerId)) return;
        activePointersRef.current.delete(e.pointerId);
        if (activePointersRef.current.size < 2) {
          pinchRef.current = null;
          setIsPinching(false);
        }
      };
      const handleWindowReset = () => {
        activePointersRef.current.clear();
        pinchRef.current = null;
        setIsPinching(false);
        if (isDrawingRef.current) {
          isDrawingRef.current = false;
          activeStrokeRef.current = null;
        }
      };
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          handleWindowReset();
        }
      };
      window.addEventListener('pointerup', handleGlobalPointerEnd);
      window.addEventListener('pointercancel', handleGlobalPointerEnd);
      window.addEventListener('blur', handleWindowReset);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
        window.removeEventListener('pointerup', handleGlobalPointerEnd);
        window.removeEventListener('pointercancel', handleGlobalPointerEnd);
        window.removeEventListener('blur', handleWindowReset);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }, [readOnly]);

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
      const now = Date.now();
      const activeCount = upsertActivePointer(
        activePointersRef.current,
        {
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          pointerType: e.pointerType,
          isPrimary: e.isPrimary,
          buttons: e.buttons
        },
        now
      );

      // Two fingers: switch cleanly into pinch-zoom + pan and cancel any accidental stroke
      if (activeCount === 2) {
        if (isDrawingRef.current) {
          isDrawingRef.current = false;
          activeStrokeRef.current = null;
          redraw();
        }
        const pts = Array.from(activePointersRef.current.values());
        const vpRect = viewportRef.current?.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - (vpRect?.left || 0);
        const midY = (pts[0].y + pts[1].y) / 2 - (vpRect?.top || 0);
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        pinchRef.current = {
          startDist: dist,
          startScale: viewRef.current.scale,
          startMidX: midX,
          startMidY: midY,
          startOx: viewRef.current.ox,
          startOy: viewRef.current.oy
        };
        setIsPinching(true);
        return;
      }

      const pt = getNormalizedPoint(e);
      if (!pt) return;

      if (tool === 'fill') {
        // Fill is an instant tap — release from pointer map immediately so it can never leak a zombie pointer
        activePointersRef.current.delete(e.pointerId);
        audio.playBucketSplat();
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

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported or already lost
      }
      isDrawingRef.current = true;
      const stroke: SketchStroke =
        tool === 'fill_poly'
          ? {
              kind: 'fill_poly',
              color,
              width: 0,
              pts: [pt]
            }
          : {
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
      if (readOnly) return;
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
          pointerType: e.pointerType,
          lastSeen: Date.now()
        });
      }

      if (activePointersRef.current.size === 2 && pinchRef.current) {
        e.preventDefault();
        const pts = Array.from(activePointersRef.current.values());
        const vpRect = viewportRef.current?.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - (vpRect?.left || 0);
        const midY = (pts[0].y + pts[1].y) / 2 - (vpRect?.top || 0);
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const p = pinchRef.current;
        const nextScale = Math.max(1, Math.min(4, p.startScale * (dist / p.startDist)));
        const ratio = nextScale / p.startScale;
        const nextOx = midX - (p.startMidX - p.startOx) * ratio;
        const nextOy = midY - (p.startMidY - p.startOy) * ratio;
        setView(clampView(nextScale, nextOx, nextOy));
        return;
      }

      if (!isDrawingRef.current || !activeStrokeRef.current) return;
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

    const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
      if (e) {
        activePointersRef.current.delete(e.pointerId);
      } else {
        activePointersRef.current.clear();
      }
      if (activePointersRef.current.size < 2) {
        pinchRef.current = null;
        setIsPinching(false);
      }
      if (!isDrawingRef.current || !activeStrokeRef.current) return;
      isDrawingRef.current = false;
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      // Preserve exact final release point if distinct from last recorded sample
      if (e && finished.pts.length > 0) {
        const endPt = getNormalizedPoint(e);
        const last = finished.pts[finished.pts.length - 1];
        if (endPt && (endPt[0] !== last[0] || endPt[1] !== last[1])) {
          finished.pts.push(endPt);
        }
      }
      if (finished.kind === 'fill_poly' && finished.pts.length < 3) {
        redraw();
        return;
      }
      if (onChange) {
        onChange([...strokes, finished]);
      }
    };

    const handleUndo = () => {
      if (readOnly || !onChange || strokes.length === 0) return;
      audio.playUndo();
      onChange(strokes.slice(0, -1));
    };

    const handleClear = () => {
      if (readOnly || !onChange || strokes.length === 0) return;
      onChange([]);
    };

    return (
      <div className={`w-full flex flex-col gap-2.5 ${className}`}>
        {/* Canvas frame styled like a clamped sketchpad sheet */}
        <div
          ref={viewportRef}
          className="relative w-full max-w-[520px] mx-auto aspect-square border-[3px] border-[#1f2022] rounded-lg shadow-[5px_5px_0_#1f2022] overflow-hidden"
          style={{ backgroundColor: activeBg }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            onLostPointerCapture={finishStroke}
            className={`w-full h-full block touch-none ${
              readOnly
                ? 'cursor-default'
                : tool === 'fill'
                ? 'cursor-cell'
                : 'cursor-crosshair'
            }`}
            style={{
              touchAction: 'none',
              transform:
                !readOnly && view.scale > 1.001
                  ? `translate(${view.ox}px, ${view.oy}px) scale(${view.scale})`
                  : undefined,
              transformOrigin: '0 0'
            }}
          />
          {!readOnly && (view.scale > 1.01 || isPinching) && (
            <button
              type="button"
              onClick={resetZoom}
              className="absolute top-2 right-2 btn-stamp bg-[#faf6ec] text-[#1f2022] px-2.5 py-1 text-[11px] font-mono font-bold z-10"
              title="Reset zoom and touch state to 1x"
            >
              {view.scale > 1.01 ? `${view.scale.toFixed(1)}× Reset` : 'Reset Touch'}
            </button>
          )}
        </div>

        {/* Drawing Toolbar */}
        {!readOnly && (
          <div className="card-print bg-[#faf6ec] px-3 py-2.5 flex flex-col gap-2.5">
            {/* Row 1: Expanded Ink Palette (use Fill tool to tint the full canvas any color) */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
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
                  onClick={() => setTool('fill_poly')}
                  className={`px-2 py-1.5 rounded border-2 font-mono text-[11px] font-bold flex items-center gap-1 transition ${
                    tool === 'fill_poly'
                      ? 'bg-[#2e6f56] text-[#faf6ec] border-[#1f2022]'
                      : 'bg-[#ede5d4] text-[#4e4a41] border-[#b8ae99] hover:border-[#1f2022]'
                  }`}
                  title="Freehand lasso shape fill (drag around a shape to fill it)"
                >
                  <Pentagon className="w-3.5 h-3.5" />
                  <span>Lasso</span>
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
