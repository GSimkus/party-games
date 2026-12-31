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
  tolerance = 32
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

  ctx.putImageData(imgData, 0, 0);
}
