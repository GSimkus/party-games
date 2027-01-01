import { describe, expect, it } from 'vitest';
import { compileShapePrimitive } from '../shapePrimitives';
import { buildProceduralDoodle, detectSpatialRelation, inferWearSlot } from '../doodleLibrary';

function avgY(strokes: { pts: [number, number][] }[]): number {
  const all = strokes.flatMap((s) => s.pts);
  return all.reduce((sum, p) => sum + p[1], 0) / Math.max(1, all.length);
}

describe('shapePrimitives & spatial anchor doodle composition', () => {
  it('compiles ellipse/circle/rect/triangle/arc/line into valid strokes and fills', () => {
    const circle = compileShapePrimitive({
      shape: 'circle',
      cx: 50,
      cy: 40,
      r: 15,
      stroke: '#1f2022',
      fill: '#f2d64b'
    });
    expect(circle).toHaveLength(2);
    expect(circle[0].kind).toBe('fill_poly');
    expect(circle[0].pts.length).toBeGreaterThanOrEqual(16);
    expect(circle[1].kind).toBe('stroke');
    expect(circle[1].pts.length).toBeGreaterThanOrEqual(16);

    const rect = compileShapePrimitive({ shape: 'rect', x: 10, y: 20, w: 30, h: 40, fill: '#c83e2b' });
    expect(rect).toHaveLength(2);
    expect(rect[0].kind).toBe('fill_poly');
    expect(rect[0].pts).toHaveLength(4);
    expect(rect[1].kind).toBe('stroke');

    const tri = compileShapePrimitive({ shape: 'triangle', pts: [[50, 10], [80, 70], [20, 70]], fill: '#5aa6c8' });
    expect(tri).toHaveLength(2);
    expect(tri[0].kind).toBe('fill_poly');
    expect(tri[1].pts[0]).toEqual(tri[1].pts[tri[1].pts.length - 1]);

    const arc = compileShapePrimitive({ shape: 'arc', cx: 50, cy: 50, r: 20, startDeg: 0, endDeg: 180 });
    expect(arc).toHaveLength(1);
    expect(arc[0].pts.length).toBeGreaterThan(5);

    const line = compileShapePrimitive({ shape: 'line', x1: 10, y1: 10, x2: 90, y2: 90 });
    expect(line).toHaveLength(1);
    expect(line[0].pts).toEqual([[0.1, 0.1], [0.9, 0.9]]);
  });

  it('detects wearing / riding / holding spatial prepositions', () => {
    expect(detectSpatialRelation('A whale wearing a hat')).toBe('wearing');
    expect(detectSpatialRelation('A shark riding a bicycle')).toBe('riding');
    expect(detectSpatialRelation('A duck holding an umbrella')).toBe('holding');
    expect(detectSpatialRelation('A robot with a pizza')).toBe('holding');
    expect(detectSpatialRelation('Cat and rocket')).toBe('side');
  });

  it('infers context-dependent wearing slots (top, eyes, neck, torso, feet)', () => {
    expect(inferWearSlot('A whale wearing a hat')).toBe('top');
    expect(inferWearSlot('An owl wearing sunglasses')).toBe('eyes');
    expect(inferWearSlot('A mountain wearing a scarf')).toBe('neck');
    expect(inferWearSlot('A pineapple wearing a suit')).toBe('torso');
    expect(inferWearSlot('A duck wearing boots')).toBe('feet');
  });

  it('places worn hat above the whale and rider above the bicycle', () => {
    const whaleHat = buildProceduralDoodle('A whale wearing a hat');
    expect(whaleHat.length).toBeGreaterThan(4);
    const hatStrokes = whaleHat.slice(-3); // crown has 3 strokes
    const whaleStrokes = whaleHat.slice(0, -3);
    expect(avgY(hatStrokes)).toBeLessThan(avgY(whaleStrokes));

    const sharkBike = buildProceduralDoodle('A shark riding a bicycle');
    expect(sharkBike.length).toBeGreaterThan(6);
    const bikeStrokes = sharkBike.slice(0, 7); // bicycle placed first, shark second
    const sharkStrokes = sharkBike.slice(7);
    expect(avgY(sharkStrokes)).toBeLessThan(avgY(bikeStrokes));
  });
});
