import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

/**
 * Keeps the screen awake while `active` is true (e.g. while hosting a room on
 * a smartphone so WebRTC isn't dropped when the device auto-locks).
 * Silently no-ops on browsers without Screen Wake Lock support.
 */
export function useWakeLock(active: boolean): boolean {
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    if (!active) {
      setIsLocked(false);
      return;
    }

    const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
    if (!nav?.wakeLock?.request) return;

    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        const next: WakeLockSentinelLike = await nav.wakeLock.request('screen');
        if (cancelled) {
          await next.release().catch(() => {});
          return;
        }
        sentinel = next;
        setIsLocked(true);
        next.addEventListener?.('release', () => {
          if (!cancelled) setIsLocked(false);
        });
      } catch {
        // Permission denied or low-battery mode — fail safely
        if (!cancelled) setIsLocked(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) {
        acquire();
      }
    };

    acquire();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel && !sentinel.released) {
        sentinel.release().catch(() => {});
      }
      setIsLocked(false);
    };
  }, [active]);

  return isLocked;
}
