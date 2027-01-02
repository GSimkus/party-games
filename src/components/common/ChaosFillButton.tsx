import React, { useEffect, useState } from 'react';
import { Dices, WifiOff } from 'lucide-react';

interface ChaosFillButtonProps {
  /** Number of waiting players who are currently disconnected/offline. */
  offlineCount: number;
  /** Number of waiting players who are currently online and still composing. */
  onlineCount: number;
  /** Changes whenever the round, step, or phase changes so timers & confirms reset. */
  phaseKey: string;
  /** Fills only disconnected/offline waiting seats without touching live players. */
  onFillOffline?: () => void;
  /** Fills all remaining waiting seats (including active online players). */
  onFillAll: () => void;
  /** Seconds to wait before allowing a fill of active online players. Default: 20s. */
  graceSeconds?: number;
  className?: string;
}

/**
 * Last-minute Chaos fill control:
 * - Never fires proactively at the start of a turn for active online players.
 * - Immediately offers "Fill N offline" when disconnected seats are blocking a phase.
 * - Unlocks "Chaos-fill waiting" for active online players only after a grace window
 *   and requires a 2-tap confirmation so live teammates' work isn't accidentally overwritten.
 */
export const ChaosFillButton: React.FC<ChaosFillButtonProps> = ({
  offlineCount,
  onlineCount,
  phaseKey,
  onFillOffline,
  onFillAll,
  graceSeconds = 20,
  className = ''
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [confirmingAll, setConfirmingAll] = useState(false);

  useEffect(() => {
    setElapsed(0);
    setConfirmingAll(false);
    const id = setInterval(() => {
      setElapsed((prev) => (prev >= graceSeconds ? prev : prev + 1));
    }, 1000);
    return () => clearInterval(id);
  }, [phaseKey, graceSeconds]);

  useEffect(() => {
    if (!confirmingAll) return;
    const t = setTimeout(() => setConfirmingAll(false), 5000);
    return () => clearTimeout(t);
  }, [confirmingAll]);

  if (offlineCount <= 0 && onlineCount <= 0) return null;

  const canFillOnline = onlineCount > 0 && elapsed >= graceSeconds;

  return (
    <div className={`inline-flex items-center justify-center gap-2 flex-wrap ${className}`}>
      {offlineCount > 0 && onFillOffline && (
        <button
          type="button"
          onClick={onFillOffline}
          className="btn-stamp px-3.5 py-1.5 bg-[#fff3cd] text-[#6b4e00] text-xs inline-flex items-center gap-1.5"
          title="Fill only disconnected/offline players with last-minute chaos answers"
        >
          <WifiOff className="w-3.5 h-3.5" />
          <span>Fill {offlineCount} offline</span>
        </button>
      )}

      {canFillOnline && (
        <button
          type="button"
          onClick={() => {
            if (!confirmingAll) {
              setConfirmingAll(true);
              return;
            }
            setConfirmingAll(false);
            onFillAll();
          }}
          className={`btn-stamp px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 ${
            confirmingAll
              ? 'bg-[#c83e2b] text-[#faf6ec]'
              : 'bg-[#fceae7] text-[#8d2416]'
          }`}
          title="Last-minute fallback: fill remaining waiting players with chaos answers"
        >
          <Dices className="w-3.5 h-3.5" />
          <span>
            {confirmingAll
              ? `Confirm fill ${onlineCount + offlineCount} waiting?`
              : 'Chaos-fill waiting'}
          </span>
        </button>
      )}
    </div>
  );
};
