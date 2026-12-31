import React, { useRef, useState, useCallback } from 'react';
import { PlayerGuess } from '../../types/spectrum';
import { Player } from '../../types/network';
import { audio } from '../../utils/audioService';
import { SPECTRUM_CONFIG } from './spectrumLogic';

interface RadialDialProps {
  value: number; // 0 to 100
  onChange?: (val: number) => void;
  disabled?: boolean;
  target?: number; // 0 to 100 (only passed or visible when reveal is open)
  showVisor?: boolean; // true = visor covers the target
  guesses?: Record<string, PlayerGuess>;
  players?: Player[];
  myPlayerId?: string;
  showAllNeedles?: boolean;
  meanGuess?: number;
  stdDev?: number;
  className?: string;
}

export const RadialDial: React.FC<RadialDialProps> = ({
  value,
  onChange,
  disabled = false,
  target,
  showVisor = true,
  guesses = {},
  players = [],
  myPlayerId,
  showAllNeedles = false,
  meanGuess,
  stdDev,
  className = ''
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastTickValRef = useRef(value);

  // SVG Geometry Constants
  // Center is at (200, 190), Radius is 150
  // Semicircle from angle 180° (left, value 0) to 0° (right, value 100)
  const CX = 200;
  const CY = 185;
  const R_OUTER = 155;
  const R_INNER = 100;
  const NEEDLE_LEN = 145;

  // Convert 0..100 value to angle in degrees (180° on left to 0° on right)
  const valueToAngleDeg = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return 180 - (clamped / 100) * 180;
  };

  // Convert angle in degrees to (x, y) coordinates
  const polarToCartesian = (cx: number, cy: number, r: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy - r * Math.sin(rad)
    };
  };

  // Convert mouse/touch position to 0..100 value
  const handlePointer = useCallback((clientX: number, clientY: number) => {
    if (!svgRef.current || disabled || !onChange) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = clientX - rect.left - (rect.width * (CX / 400));
    const y = clientY - rect.top - (rect.height * (CY / 240));

    // Calculate angle in radians from positive X axis (counterclockwise)
    let angleRad = Math.atan2(-y, x);
    let angleDeg = (angleRad * 180) / Math.PI;
    if (angleDeg < 0) {
      // Below horizontal
      angleDeg = x >= 0 ? 0 : 180;
    }

    // Map 180 (left) -> 0, 0 (right) -> 100
    const calculatedVal = Math.round(((180 - angleDeg) / 180) * 100);
    const clamped = Math.max(0, Math.min(100, calculatedVal));

    if (Math.abs(clamped - lastTickValRef.current) >= 1.5) {
      audio.playTick(1 + (clamped / 100) * 0.5);
      lastTickValRef.current = clamped;
    }

    onChange(clamped);
  }, [disabled, onChange]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || !onChange) return;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    handlePointer(e.clientX, e.clientY);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    handlePointer(e.clientX, e.clientY);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Generate target arc wedge path
  const createArcWedge = (startVal: number, endVal: number, rIn: number, rOut: number) => {
    const a1 = valueToAngleDeg(startVal);
    const a2 = valueToAngleDeg(endVal);
    const p1 = polarToCartesian(CX, CY, rOut, a1);
    const p2 = polarToCartesian(CX, CY, rOut, a2);
    const p3 = polarToCartesian(CX, CY, rIn, a2);
    const p4 = polarToCartesian(CX, CY, rIn, a1);

    const largeArc = Math.abs(a1 - a2) > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${rOut} ${rOut} 0 ${largeArc} 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rIn} ${rIn} 0 ${largeArc} 0 ${p4.x} ${p4.y} Z`;
  };

  // Target zones calculation when target is present
  const renderTargetWedges = () => {
    if (target === undefined || showVisor) return null;

    const { BULLSEYE, INNER, MID, OUTER } = SPECTRUM_CONFIG.ZONES;

    const outerLeft = Math.max(0, target - OUTER.maxDiff);
    const outerRight = Math.min(100, target + OUTER.maxDiff);
    const midLeft = Math.max(0, target - MID.maxDiff);
    const midRight = Math.min(100, target + MID.maxDiff);
    const innerLeft = Math.max(0, target - INNER.maxDiff);
    const innerRight = Math.min(100, target + INNER.maxDiff);
    const bullseyeLeft = Math.max(0, target - BULLSEYE.maxDiff);
    const bullseyeRight = Math.min(100, target + BULLSEYE.maxDiff);

    return (
      <g className="transition-opacity duration-700 animate-fade-in">
        {/* Outer Ring (+1 pt) */}
        <path d={createArcWedge(outerLeft, outerRight, R_INNER, R_OUTER)} fill="#0284c7" opacity="0.8" />
        {/* Mid Ring (+2 pts) */}
        <path d={createArcWedge(midLeft, midRight, R_INNER, R_OUTER)} fill="#eab308" opacity="0.85" />
        {/* Inner Ring (+3 pts) */}
        <path d={createArcWedge(innerLeft, innerRight, R_INNER, R_OUTER)} fill="#ea580c" opacity="0.9" />
        {/* Bullseye (+4 pts) */}
        <path d={createArcWedge(bullseyeLeft, bullseyeRight, R_INNER, R_OUTER)} fill="#dc2626" opacity="0.95" />
        {/* Center Target Indicator Line */}
        {(() => {
          const pt = polarToCartesian(CX, CY, R_OUTER + 8, valueToAngleDeg(target));
          const pInner = polarToCartesian(CX, CY, R_INNER - 8, valueToAngleDeg(target));
          return (
            <line
              x1={pInner.x}
              y1={pInner.y}
              x2={pt.x}
              y2={pt.y}
              stroke="#ffffff"
              strokeWidth="3"
              strokeDasharray="3 3"
            />
          );
        })()}
      </g>
    );
  };

  const needleAngle = valueToAngleDeg(value);
  const needleTip = polarToCartesian(CX, CY, NEEDLE_LEN, needleAngle);

  return (
    <div className={`relative flex flex-col items-center select-none ${className}`}>
      <svg
        ref={svgRef}
        viewBox="0 0 400 230"
        className={`w-full max-w-lg overflow-visible touch-none drop-shadow-2xl ${
          disabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {/* Background Track Arc */}
        <defs>
          <linearGradient id="spectrumGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="30%" stopColor="#818cf8" />
            <stop offset="70%" stopColor="#c084fc" />
            <stop offset="100%" stopColor="#f43f5e" />
          </linearGradient>
          <filter id="dialGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Outer Ring Border */}
        <path
          d={createArcWedge(0, 100, R_INNER - 4, R_OUTER + 4)}
          fill="#1e293b"
          stroke="#334155"
          strokeWidth="2"
        />

        {/* Gradient Track */}
        <path
          d={createArcWedge(0, 100, R_INNER, R_OUTER)}
          fill="url(#spectrumGradient)"
          opacity="0.25"
        />

        {/* Tick Marks */}
        {Array.from({ length: 21 }).map((_, i) => {
          const tickVal = i * 5;
          const a = valueToAngleDeg(tickVal);
          const isMajor = i % 2 === 0;
          const r1 = R_OUTER - (isMajor ? 12 : 6);
          const p1 = polarToCartesian(CX, CY, r1, a);
          const p2 = polarToCartesian(CX, CY, R_OUTER, a);
          return (
            <line
              key={i}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#64748b"
              strokeWidth={isMajor ? 2 : 1}
              opacity={isMajor ? 0.8 : 0.4}
            />
          );
        })}

        {/* Target Zones (if revealed) */}
        {renderTargetWedges()}

        {/* Sliding Visor Cover */}
        {showVisor && (
          <g className="transition-transform duration-700 ease-out">
            <path
              d={createArcWedge(0, 100, R_INNER - 2, R_OUTER + 2)}
              fill="#0f172a"
              stroke="#475569"
              strokeWidth="2"
              opacity="0.96"
            />
            {/* Visor Slats / Pattern */}
            {Array.from({ length: 9 }).map((_, i) => {
              const a = 180 - i * 22.5;
              const p1 = polarToCartesian(CX, CY, R_INNER + 8, a);
              const p2 = polarToCartesian(CX, CY, R_OUTER - 8, a);
              return (
                <line
                  key={i}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#334155"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
              );
            })}
            <text
              x={CX}
              y={CY - 120}
              textAnchor="middle"
              className="text-[12px] font-bold fill-slate-400 uppercase tracking-widest"
            >
              🔒 Secret Target Zone
            </text>
          </g>
        )}

        {/* Mean & StdDev Range Marker in Reveal */}
        {!showVisor && meanGuess !== undefined && (
          <g>
            {stdDev !== undefined && stdDev > 0 && (
              <path
                d={createArcWedge(
                  Math.max(0, meanGuess - stdDev),
                  Math.min(100, meanGuess + stdDev),
                  R_INNER + 10,
                  R_OUTER - 10
                )}
                fill="#ffffff"
                opacity="0.15"
              />
            )}
            {/* Mean dotted line */}
            {(() => {
              const p1 = polarToCartesian(CX, CY, R_INNER, valueToAngleDeg(meanGuess));
              const p2 = polarToCartesian(CX, CY, R_OUTER, valueToAngleDeg(meanGuess));
              return (
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#38bdf8"
                  strokeWidth="3"
                  strokeDasharray="3 3"
                />
              );
            })()}
          </g>
        )}

        {/* Other Players' Needles (Live Ghost or Reveal mode) */}
        {showAllNeedles &&
          Object.entries(guesses).map(([pid, pGuess]) => {
            if (pid === myPlayerId && showVisor) return null; // My needle rendered separately below
            const p = players.find(x => x.id === pid);
            const pAngle = valueToAngleDeg(pGuess.guess);
            const pt = polarToCartesian(CX, CY, NEEDLE_LEN - 10, pAngle);
            const playerColor = p?.color || '#a855f7';

            return (
              <g key={pid} className="transition-all duration-300">
                <line
                  x1={CX}
                  y1={CY}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={playerColor}
                  strokeWidth="2.5"
                  opacity={showVisor ? 0.45 : 0.85}
                />
                <circle cx={pt.x} cy={pt.y} r="6" fill={playerColor} stroke="#ffffff" strokeWidth="1.5" />
                <text
                  x={pt.x}
                  y={pt.y - 10}
                  textAnchor="middle"
                  className="text-[10px] font-bold fill-white drop-shadow"
                >
                  {p?.avatar || '👤'}
                </text>
              </g>
            );
          })}

        {/* Active Player Main Needle */}
        <g className="transition-transform duration-75">
          {/* Needle Shadow */}
          <line
            x1={CX + 2}
            y1={CY + 2}
            x2={needleTip.x + 2}
            y2={needleTip.y + 2}
            stroke="#000000"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.4"
          />
          {/* Main Needle Line */}
          <line
            x1={CX}
            y1={CY}
            x2={needleTip.x}
            y2={needleTip.y}
            stroke="#ffffff"
            strokeWidth="4.5"
            strokeLinecap="round"
            filter="url(#dialGlow)"
          />
          {/* Needle Center Pivot Hub */}
          <circle cx={CX} cy={CY} r="22" fill="#0f172a" stroke="#ffffff" strokeWidth="3.5" />
          <circle cx={CX} cy={CY} r="10" fill="#6366f1" />
        </g>
      </svg>

      {/* Needle Fine-Tune Controls for Precision on Mobile */}
      {!disabled && onChange && (
        <div className="flex items-center gap-3 mt-3">
          <button
            type="button"
            onClick={() => {
              const next = Math.max(0, value - 1);
              onChange(next);
              audio.playTick(0.8);
            }}
            className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 font-bold flex items-center justify-center border border-slate-700 shadow-md"
            title="Nudge Left"
          >
            ◀
          </button>
          <span className="text-xl font-mono font-bold w-14 text-center text-indigo-400 bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
            {value}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = Math.min(100, value + 1);
              onChange(next);
              audio.playTick(1.2);
            }}
            className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 font-bold flex items-center justify-center border border-slate-700 shadow-md"
            title="Nudge Right"
          >
            ▶
          </button>
        </div>
      )}
    </div>
  );
};
