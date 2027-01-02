export interface TrackedPointer {
  x: number;
  y: number;
  pointerType: string;
  lastSeen: number;
}

export interface IncomingPointerInfo {
  pointerId: number;
  x: number;
  y: number;
  pointerType: string;
  isPrimary?: boolean;
  buttons?: number;
}

/** Evict any tracked pointer that hasn't fired an event for > 2.5s (missed pointerup/cancel). */
export const STALE_POINTER_MS = 2500;
/** If a fresh primary touch begins and all other tracked touches have been idle > 1.2s, clear them. */
export const PRIMARY_TOUCH_STALE_MS = 1200;

/**
 * Removes zombie pointers left behind when mobile browsers swallow `pointerup` or `pointercancel`
 * (e.g., OS edge-swipe navigation, notification shade, app switch, palm rejection).
 */
export function pruneStalePointers(
  map: Map<number, TrackedPointer>,
  now: number,
  incoming?: Pick<IncomingPointerInfo, 'pointerId' | 'pointerType' | 'isPrimary' | 'buttons'>
): number {
  let evicted = 0;

  for (const [id, entry] of Array.from(map.entries())) {
    if (incoming && id === incoming.pointerId) continue;

    if (now - entry.lastSeen > STALE_POINTER_MS) {
      map.delete(id);
      evicted++;
      continue;
    }

    if (incoming && incoming.pointerType === 'mouse' && incoming.buttons === 0 && entry.pointerType === 'mouse') {
      map.delete(id);
      evicted++;
    }
  }

  // If a brand-new primary touch arrives and every previously tracked pointer has been
  // completely silent for > 1.2s, those prior entries are zombies from an ended gesture.
  if (incoming && incoming.pointerType === 'touch' && incoming.isPrimary && map.size > 0) {
    const others = Array.from(map.entries()).filter(([id]) => id !== incoming.pointerId);
    if (others.length > 0 && others.every(([, entry]) => now - entry.lastSeen > PRIMARY_TOUCH_STALE_MS)) {
      for (const [id] of others) {
        map.delete(id);
        evicted++;
      }
    }
  }

  return evicted;
}

/**
 * Upserts a pointer into the active gesture map, pruning stale entries and capping
 * to at most the 2 most recent pointers so drawing can NEVER permanently deadlock at `size > 2`.
 */
export function upsertActivePointer(
  map: Map<number, TrackedPointer>,
  incoming: IncomingPointerInfo,
  now: number
): number {
  pruneStalePointers(map, now, incoming);

  map.set(incoming.pointerId, {
    x: incoming.x,
    y: incoming.y,
    pointerType: incoming.pointerType,
    lastSeen: now
  });

  if (map.size > 2) {
    const sorted = Array.from(map.entries()).sort((a, b) => a[1].lastSeen - b[1].lastSeen);
    while (sorted.length > 2) {
      const oldest = sorted.shift();
      if (oldest) map.delete(oldest[0]);
    }
  }

  return map.size;
}
