import { describe, expect, it } from 'vitest';
import {
  PRIMARY_TOUCH_STALE_MS,
  STALE_POINTER_MS,
  TrackedPointer,
  pruneStalePointers,
  upsertActivePointer
} from '../pointerTracker';

describe('SketchCanvas pointerTracker (multitouch zombie protection)', () => {
  it('supports clean 1-finger draw and 2-finger pinch transitions', () => {
    const map = new Map<number, TrackedPointer>();
    const c1 = upsertActivePointer(
      map,
      { pointerId: 1, x: 100, y: 100, pointerType: 'touch', isPrimary: true },
      1000
    );
    expect(c1).toBe(1);

    const c2 = upsertActivePointer(
      map,
      { pointerId: 2, x: 200, y: 200, pointerType: 'touch', isPrimary: false },
      1050
    );
    expect(c2).toBe(2);
  });

  it('evicts stale zombie pointers after STALE_POINTER_MS so single-finger touch never traps in pinch mode', () => {
    const map = new Map<number, TrackedPointer>();
    // Finger 1 landed earlier and browser swallowed pointerup
    upsertActivePointer(
      map,
      { pointerId: 10, x: 50, y: 50, pointerType: 'touch', isPrimary: true },
      1000
    );

    // 3 seconds later, user touches with 1 finger (new pointerId 11)
    const count = upsertActivePointer(
      map,
      { pointerId: 11, x: 120, y: 120, pointerType: 'touch', isPrimary: true },
      1000 + STALE_POINTER_MS + 100
    );
    expect(count).toBe(1);
    expect(map.has(10)).toBe(false);
    expect(map.has(11)).toBe(true);
  });

  it('evicts idle prior touches after PRIMARY_TOUCH_STALE_MS when a fresh primary touch begins', () => {
    const map = new Map<number, TrackedPointer>();
    upsertActivePointer(
      map,
      { pointerId: 1, x: 50, y: 50, pointerType: 'touch', isPrimary: false },
      1000
    );

    const count = upsertActivePointer(
      map,
      { pointerId: 2, x: 80, y: 80, pointerType: 'touch', isPrimary: true },
      1000 + PRIMARY_TOUCH_STALE_MS + 50
    );
    expect(count).toBe(1);
    expect(map.has(1)).toBe(false);
    expect(map.has(2)).toBe(true);
  });

  it('caps active pointers to 2 so a 3rd touch / palm never deadlocks the canvas', () => {
    const map = new Map<number, TrackedPointer>();
    upsertActivePointer(map, { pointerId: 1, x: 10, y: 10, pointerType: 'touch' }, 1000);
    upsertActivePointer(map, { pointerId: 2, x: 20, y: 20, pointerType: 'touch' }, 1100);
    const count = upsertActivePointer(map, { pointerId: 3, x: 30, y: 30, pointerType: 'touch' }, 1200);

    expect(count).toBe(2);
    expect(map.has(1)).toBe(false);
    expect(map.has(2)).toBe(true);
    expect(map.has(3)).toBe(true);
  });

  it('prunes stale mouse pointers when buttons === 0', () => {
    const map = new Map<number, TrackedPointer>();
    upsertActivePointer(map, { pointerId: 1, x: 10, y: 10, pointerType: 'mouse', buttons: 1 }, 1000);

    const evicted = pruneStalePointers(map, 1100, {
      pointerId: 2,
      pointerType: 'mouse',
      buttons: 0
    });
    expect(evicted).toBe(1);
    expect(map.size).toBe(0);
  });
});
