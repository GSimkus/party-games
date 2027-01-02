export function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [31, 32, 34, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

/**
 * Iterative scanline flood-fill on a Canvas 2D context (MS Paint style bucket tool).
 * Uses a small per-channel tolerance so anti-aliased ink edges don't leave halos.
 */
export function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  normX: number,
  normY: number,
  fillHex: string,
  tolerance = 32,
  paletteHexes?: string[]
): void {
  const w = Math.max(1, Math.floor(canvasWidth));
  const h = Math.max(1, Math.floor(canvasHeight));
  const startX = Math.max(0, Math.min(w - 1, Math.floor(normX * w)));
  const startY = Math.max(0, Math.min(h - 1, Math.floor(normY * h)));

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return;
  }

  const data = imgData.data;
  const [fillR, fillG, fillB, fillA] = hexToRgba(fillHex);

  const startIdx = (startY * w + startX) * 4;
  const targetR = data[startIdx];
  const targetG = data[startIdx + 1];
  const targetB = data[startIdx + 2];
  const targetA = data[startIdx + 3];

  // Bail out if target pixel is already the fill color
  if (
    Math.abs(targetR - fillR) <= 4 &&
    Math.abs(targetG - fillG) <= 4 &&
    Math.abs(targetB - fillB) <= 4 &&
    Math.abs(targetA - fillA) <= 4
  ) {
    return;
  }

  const matchesTarget = (idx: number) =>
    Math.abs(data[idx] - targetR) <= tolerance &&
    Math.abs(data[idx + 1] - targetG) <= tolerance &&
    Math.abs(data[idx + 2] - targetB) <= tolerance &&
    Math.abs(data[idx + 3] - targetA) <= tolerance;

  const stack: number[] = [startX, startY];
  const visited = new Uint8Array(w * h);

  while (stack.length > 0) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    if (y < 0 || y >= h || x < 0 || x >= w) continue;

    // Move left to the start of the span
    while (x >= 0) {
      const pIdx = (y * w + x) * 4;
      if (!visited[y * w + x] && matchesTarget(pIdx)) {
        x--;
      } else {
        break;
      }
    }
    x++;

    let spanUp = false;
    let spanDown = false;

    while (x < w) {
      const flat = y * w + x;
      const pIdx = flat * 4;
      if (visited[flat] || !matchesTarget(pIdx)) break;

      visited[flat] = 1;
      data[pIdx] = fillR;
      data[pIdx + 1] = fillG;
      data[pIdx + 2] = fillB;
      data[pIdx + 3] = fillA;

      if (y > 0) {
        const upFlat = (y - 1) * w + x;
        const upMatch = !visited[upFlat] && matchesTarget(upFlat * 4);
        if (upMatch && !spanUp) {
          stack.push(x, y - 1);
          spanUp = true;
        } else if (!upMatch && spanUp) {
          spanUp = false;
        }
      }

      if (y < h - 1) {
        const downFlat = (y + 1) * w + x;
        const downMatch = !visited[downFlat] && matchesTarget(downFlat * 4);
        if (downMatch && !spanDown) {
          stack.push(x, y + 1);
          spanDown = true;
        } else if (!downMatch && spanDown) {
          spanDown = false;
        }
      }

      x++;
    }
  }

  // 1px anti-aliasing halo pass using our finite palette:
  // A fringe pixel between `target` and a contrasting ink color is blended
  // toward `fill` proportionally to how close it still is to `target`,
  // while pixels belonging to any neighboring solid ink color stay untouched.
  const otherPalette = (paletteHexes || [])
    .map(hexToRgba)
    .filter(([pr, pg, pb]) => {
      const dr = pr - targetR;
      const dg = pg - targetG;
      const db = pb - targetB;
      return dr * dr + dg * dg + db * db > tolerance * tolerance;
    });

  const distSq = (r1: number, g1: number, b1: number, r2: number, g2: number, b2: number) => {
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return dr * dr + dg * dg + db * db;
  };

  const borderToBlend: Array<{ idx: number; weight: number }> = [];
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const flat = row + x;
      if (visited[flat]) continue;
      const touchesFill =
        (x > 0 && visited[flat - 1]) ||
        (x < w - 1 && visited[flat + 1]) ||
        (y > 0 && visited[flat - w]) ||
        (y < h - 1 && visited[flat + w]);
      if (!touchesFill) continue;

      const idx = flat * 4;
      const pr = data[idx];
      const pg = data[idx + 1];
      const pb = data[idx + 2];
      const dTarget = Math.sqrt(distSq(pr, pg, pb, targetR, targetG, targetB));

      if (otherPalette.length > 0) {
        let dNearestInk = Infinity;
        for (let k = 0; k < otherPalette.length; k++) {
          const [ir, ig, ib] = otherPalette[k];
          const d = Math.sqrt(distSq(pr, pg, pb, ir, ig, ib));
          if (d < dNearestInk) dNearestInk = d;
        }
        // Only blend if this pixel is closer to the filled target than to any other palette ink
        if (dTarget < dNearestInk) {
          const weight = dNearestInk / (dTarget + dNearestInk);
          borderToBlend.push({ idx, weight: Math.min(1, Math.max(0.55, weight)) });
        }
      } else if (dTarget <= tolerance * 3) {
        borderToBlend.push({ idx, weight: 0.75 });
      }
    }
  }

  for (let i = 0; i < borderToBlend.length; i++) {
    const { idx, weight } = borderToBlend[i];
    const inv = 1 - weight;
    data[idx] = Math.round(data[idx] * inv + fillR * weight);
    data[idx + 1] = Math.round(data[idx + 1] * inv + fillG * weight);
    data[idx + 2] = Math.round(data[idx + 2] * inv + fillB * weight);
    data[idx + 3] = Math.max(data[idx + 3], fillA);
  }

  ctx.putImageData(imgData, 0, 0);
}
