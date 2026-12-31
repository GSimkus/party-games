import { SketchStroke } from '../../types/sketch';

function clamp01(n: number): number {
  return Number(Math.max(0.02, Math.min(0.98, n)).toFixed(3));
}

function normVal(v: any, assume100: boolean): number | null {
  const n = Number(v);
  if (Number.isNaN(n)) return null;
  return assume100 ? n / 100 : n;
}

function isHexColor(v: any): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(v.trim());
}

/**
 * Compiles a single high-level shape primitive (0..100 or 0..1 coordinates)
 * into SketchStroke[] outlines + an optional interior bucket fill.
 */
export function compileShapePrimitive(raw: any): SketchStroke[] {
  if (!raw || typeof raw !== 'object') return [];
  const shape = String(raw.shape || raw.type || '').toLowerCase().trim();
  const strokeColor = isHexColor(raw.stroke || raw.color) ? (raw.stroke || raw.color).trim() : '#1f2022';
  const fillColor = isHexColor(raw.fill) ? raw.fill.trim() : null;
  const width =
    typeof raw.width === 'number' && raw.width > 0 && raw.width < 0.08 ? raw.width : 0.014;

  // Detect 0..100 vs 0..1 coordinate space from any coordinate field present
  const probeValues = [raw.cx, raw.cy, raw.rx, raw.ry, raw.r, raw.x, raw.y, raw.w, raw.h, raw.x1, raw.y1, raw.x2, raw.y2]
    .map((v) => Number(v))
    .filter((v) => !Number.isNaN(v));
  const assume100 =
    probeValues.some((v) => v > 1.5) ||
    (Array.isArray(raw.pts) && raw.pts.some((p: any) => Array.isArray(p) && (Number(p[0]) > 1.5 || Number(p[1]) > 1.5)));

  const out: SketchStroke[] = [];

  if (shape === 'circle' || shape === 'ellipse') {
    const cx = normVal(raw.cx ?? raw.x, assume100);
    const cy = normVal(raw.cy ?? raw.y, assume100);
    const rx = normVal(raw.rx ?? raw.r ?? (raw.w !== undefined ? Number(raw.w) / 2 : undefined), assume100);
    const ry = normVal(raw.ry ?? raw.r ?? (raw.h !== undefined ? Number(raw.h) / 2 : undefined), assume100);
    if (cx === null || cy === null || rx === null || ry === null || rx <= 0 || ry <= 0) return [];

    const segs = 16;
    const pts: [number, number][] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([clamp01(cx + Math.cos(a) * rx), clamp01(cy + Math.sin(a) * ry)]);
    }
    out.push({ kind: 'stroke', color: strokeColor, width, pts });
    if (fillColor) {
      out.push({ kind: 'fill', color: fillColor, width: 0, pts: [], fillPt: [clamp01(cx), clamp01(cy)] });
    }
    return out;
  }

  if (shape === 'rect' || shape === 'rectangle' || shape === 'box') {
    const x = normVal(raw.x, assume100);
    const y = normVal(raw.y, assume100);
    const w = normVal(raw.w, assume100);
    const h = normVal(raw.h, assume100);
    if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) return [];

    const x2 = x + w;
    const y2 = y + h;
    const pts: [number, number][] = [
      [clamp01(x), clamp01(y)],
      [clamp01(x2), clamp01(y)],
      [clamp01(x2), clamp01(y2)],
      [clamp01(x), clamp01(y2)],
      [clamp01(x), clamp01(y)]
    ];
    out.push({ kind: 'stroke', color: strokeColor, width, pts });
    if (fillColor) {
      out.push({
        kind: 'fill',
        color: fillColor,
        width: 0,
        pts: [],
        fillPt: [clamp01(x + w / 2), clamp01(y + h / 2)]
      });
    }
    return out;
  }

  if (shape === 'triangle' || shape === 'polygon') {
    let pts: [number, number][] = [];
    if (Array.isArray(raw.pts) && raw.pts.length >= 3) {
      for (const pair of raw.pts.slice(0, 20)) {
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const px = normVal(pair[0], assume100);
        const py = normVal(pair[1], assume100);
        if (px !== null && py !== null) pts.push([clamp01(px), clamp01(py)]);
      }
    } else if (shape === 'triangle') {
      const x = normVal(raw.x ?? raw.cx, assume100);
      const y = normVal(raw.y ?? raw.cy, assume100);
      const w = normVal(raw.w ?? raw.r ?? 20, assume100);
      const h = normVal(raw.h ?? raw.r ?? 20, assume100);
      if (x !== null && y !== null && w !== null && h !== null) {
        pts = [
          [clamp01(x), clamp01(y - h / 2)],
          [clamp01(x + w / 2), clamp01(y + h / 2)],
          [clamp01(x - w / 2), clamp01(y + h / 2)]
        ];
      }
    }
    if (pts.length < 3) return [];
    // Ensure closed polygon
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      pts.push([first[0], first[1]]);
    }
    out.push({ kind: 'stroke', color: strokeColor, width, pts });
    if (fillColor) {
      const unique = pts.slice(0, -1);
      const avgX = unique.reduce((s, p) => s + p[0], 0) / unique.length;
      const avgY = unique.reduce((s, p) => s + p[1], 0) / unique.length;
      out.push({ kind: 'fill', color: fillColor, width: 0, pts: [], fillPt: [clamp01(avgX), clamp01(avgY)] });
    }
    return out;
  }

  if (shape === 'arc') {
    const cx = normVal(raw.cx ?? raw.x, assume100);
    const cy = normVal(raw.cy ?? raw.y, assume100);
    const r = normVal(raw.r ?? raw.rx, assume100);
    if (cx === null || cy === null || r === null || r <= 0) return [];
    const startDeg = Number(raw.startDeg ?? 0);
    const endDeg = Number(raw.endDeg ?? 180);
    if (Number.isNaN(startDeg) || Number.isNaN(endDeg)) return [];

    const segs = 12;
    const pts: [number, number][] = [];
    for (let i = 0; i <= segs; i++) {
      const deg = startDeg + (i / segs) * (endDeg - startDeg);
      const rad = (deg * Math.PI) / 180;
      pts.push([clamp01(cx + Math.cos(rad) * r), clamp01(cy + Math.sin(rad) * r)]);
    }
    out.push({ kind: 'stroke', color: strokeColor, width, pts });
    return out;
  }

  if (shape === 'line') {
    const x1 = normVal(raw.x1, assume100);
    const y1 = normVal(raw.y1, assume100);
    const x2 = normVal(raw.x2, assume100);
    const y2 = normVal(raw.y2, assume100);
    if (x1 === null || y1 === null || x2 === null || y2 === null) return [];
    out.push({
      kind: 'stroke',
      color: strokeColor,
      width,
      pts: [
        [clamp01(x1), clamp01(y1)],
        [clamp01(x2), clamp01(y2)]
      ]
    });
    return out;
  }

  return [];
}
