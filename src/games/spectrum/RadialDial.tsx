import React, { useRef, useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PlayerGuess } from '../../types/spectrum';
import { Player } from '../../types/network';
import { audio } from '../../utils/audioService';
import { SPECTRUM_CONFIG } from './spectrumLogic';

interface RadialDialProps {
  value: number; // 0 to 100
  onChange?: (val: number) => void;
  disabled?: boolean;
  target?: number; // 0 to 100 (only visible when reveal is open)
  showVisor?: boolean; // true = visor covers the target
  hideMainNeedle?: boolean; // true = hide terracotta needle (e.g. TV Display before reveal!)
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
  hideMainNeedle = false,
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

  // Semicircle geometry centered at (220, 198)
  const VB_W = 440;
  const VB_H = 240;
  const CX = 220;
  const CY = 198;
  const R_FRAME = 190;
  const R_FACE = 174;
  const R_OUTER = 136;
  const R_INNER = 96;
  const NEEDLE_LEN = 148;

  const valueToAngleDeg = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return 180 - (clamped / 100) * 180;
  };

  const polarToCartesian = (cx: number, cy: number, r: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy - r * Math.sin(rad)
    };
  };

  const handlePointer = useCallback((clientX: number, clientY: number) => {
    if (!svgRef.current || disabled || !onChange) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * VB_W - CX;
    const y = ((clientY - rect.top) / rect.height) * VB_H - CY;

    let angleDeg = (Math.atan2(-y, x) * 180) / Math.PI;
    if (angleDeg < 0) {
      angleDeg = x >= 0 ? 0 : 180;
    }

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

    const pt = polarToCartesian(CX, CY, R_OUTER + 6, valueToAngleDeg(target));
    const pInner = polarToCartesian(CX, CY, R_INNER - 6, valueToAngleDeg(target));

    return (
      <g className="transition-opacity duration-500 animate-fade-in">
        {/* Outer Ring (+15 / painted muted teal) */}
        <path d={createArcWedge(outerLeft, outerRight, R_INNER, R_OUTER)} fill="#3f7e7d" stroke="#2b1e14" strokeWidth="1" />
        {/* Mid Ring (+40 / mustard) */}
        <path d={createArcWedge(midLeft, midRight, R_INNER, R_OUTER)} fill="#d9a441" stroke="#2b1e14" strokeWidth="1" />
        {/* Inner Ring (+75 / warm orange) */}
        <path d={createArcWedge(innerLeft, innerRight, R_INNER, R_OUTER)} fill="#db7d43" stroke="#2b1e14" strokeWidth="1" />
        {/* Bullseye (+100 / vermilion) */}
        <path d={createArcWedge(bullseyeLeft, bullseyeRight, R_INNER, R_OUTER)} fill="#c83e2b" stroke="#2b1e14" strokeWidth="1" />
        {/* Target hairline */}
        <line
          x1={pInner.x}
          y1={pInner.y}
          x2={pt.x}
          y2={pt.y}
          stroke="#faf6ec"
          strokeWidth="2.5"
          strokeDasharray="3 3"
        />
      </g>
    );
  };

  const needleAngle = valueToAngleDeg(value);
  const needleTip = polarToCartesian(CX, CY, NEEDLE_LEN, needleAngle);

  return (
    <div className={`relative flex flex-col items-center select-none w-full ${className}`}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className={`w-full max-w-xl overflow-visible touch-none ${
          disabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
        style={{ filter: 'drop-shadow(0 12px 20px rgba(0, 0, 0, 0.4))' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {/* Walnut molded outer shell */}
        <path
          d={`M ${CX - R_FRAME} ${CY + 8} A ${R_FRAME} ${R_FRAME} 0 0 1 ${CX + R_FRAME} ${CY + 8} Z`}
          fill="#6b4830"
          stroke="#2b1e14"
          strokeWidth="4"
          strokeLinejoin="round"
        />

        {/* Cream recessed dial face */}
        <path
          d={`M ${CX - R_FACE} ${CY} A ${R_FACE} ${R_FACE} 0 0 1 ${CX + R_FACE} ${CY} Z`}
          fill="#f7f1e3"
          stroke="#3b2b1f"
          strokeWidth="2"
        />

        {/* Inner recessed semicircular track */}
        <path
          d={createArcWedge(0, 100, R_INNER, R_OUTER)}
          fill="#e6dcc6"
          stroke="#bfb296"
          strokeWidth="1.5"
        />

        {/* Subtle inner scale arc */}
        <path
          d={`M ${CX - 78} ${CY} A 78 78 0 0 1 ${CX + 78} ${CY}`}
          fill="none"
          stroke="#d1c5aa"
          strokeWidth="1.25"
        />

        {/* Target Zones (revealed) */}
        {renderTargetWedges()}

        {/* Sliding Privacy Visor */}
        {showVisor && (
          <g>
            <path
              d={createArcWedge(0, 100, R_INNER - 2, R_OUTER + 2)}
              fill="#264247"
              stroke="#16282c"
              strokeWidth="2"
            />
            {Array.from({ length: 11 }).map((_, i) => {
              const a = 180 - i * 18;
              if (i === 0 || i === 10) return null;
              const p1 = polarToCartesian(CX, CY, R_INNER + 6, a);
              const p2 = polarToCartesian(CX, CY, R_OUTER - 6, a);
              return (
                <line
                  key={i}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#496f76"
                  strokeWidth="1.5"
                  strokeDasharray="3 4"
                />
              );
            })}
            <text
              x={CX}
              y={CY - 112}
              textAnchor="middle"
              fontFamily="IBM Plex Mono, monospace"
              fontSize="10"
              fontWeight="700"
              letterSpacing="1.8"
              fill="#f6efe1"
            >
              SECRET TARGET COVERED
            </text>
          </g>
        )}

        {/* Outer Tick Marks (uniform strokes across 0..100) */}
        {Array.from({ length: 41 }).map((_, i) => {
          const tickVal = i * 2.5;
          const a = valueToAngleDeg(tickVal);
          const isMajor = i % 10 === 0;
          const isMid = i % 2 === 0 && !isMajor;
          const r1 = R_OUTER + (isMajor ? 2 : 4);
          const r2 = R_OUTER + (isMajor ? 18 : isMid ? 12 : 8);
          const p1 = polarToCartesian(CX, CY, r1, a);
          const p2 = polarToCartesian(CX, CY, r2, a);
          return (
            <line
              key={i}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#3b2b1f"
              strokeWidth={isMajor ? 2.2 : isMid ? 1.4 : 1}
              strokeLinecap="round"
            />
          );
        })}

        {/* Scale Numbers */}
        <text x={CX - 160} y={CY - 12} textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="11" fontWeight="700" fill="#3b2b1f">
          0
        </text>
        <text x={CX - 114} y={CY - 112} textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="11" fontWeight="700" fill="#3b2b1f">
          25
        </text>
        <text x={CX} y={CY - 159} textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="11" fontWeight="700" fill="#3b2b1f">
          50
        </text>
        <text x={CX + 114} y={CY - 112} textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="11" fontWeight="700" fill="#3b2b1f">
          75
        </text>
        <text x={CX + 157} y={CY - 12} textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="11" fontWeight="700" fill="#3b2b1f">
          100
        </text>

        {/* Mean & StdDev Band in Reveal */}
        {!showVisor && meanGuess !== undefined && (
          <g>
            {stdDev !== undefined && stdDev > 0 && (
              <path
                d={createArcWedge(
                  Math.max(0, meanGuess - stdDev),
                  Math.min(100, meanGuess + stdDev),
                  R_INNER + 4,
                  R_OUTER - 4
                )}
                fill="#1f2022"
                opacity="0.12"
              />
            )}
            {(() => {
              const p1 = polarToCartesian(CX, CY, R_INNER - 4, valueToAngleDeg(meanGuess));
              const p2 = polarToCartesian(CX, CY, R_OUTER + 4, valueToAngleDeg(meanGuess));
              return (
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#1f2022"
                  strokeWidth="2.5"
                  strokeDasharray="4 3"
                />
              );
            })()}
          </g>
        )}

        {/* Other Players' Needles (bigger avatar circle + readable name pill) */}
        {showAllNeedles &&
          Object.entries(guesses).map(([pid, pGuess]) => {
            if (pid === myPlayerId && showVisor) return null;
            const p = players.find(x => x.id === pid);
            const pAngle = valueToAngleDeg(pGuess.guess);
            const pt = polarToCartesian(CX, CY, NEEDLE_LEN - 14, pAngle);
            const labelPt = polarToCartesian(CX, CY, R_OUTER + 32, pAngle);
            const playerColor = p?.color || '#2b5b6c';
            const shortName = (p?.name || '?').slice(0, 10);
            const pillW = Math.max(32, shortName.length * 6.2 + 10);

            return (
              <g key={pid} className="transition-all duration-300">
                <line
                  x1={CX}
                  y1={CY}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={playerColor}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  opacity={showVisor ? 0.55 : 0.92}
                />
                <circle cx={pt.x} cy={pt.y} r="14" fill={playerColor} stroke="#1f2022" strokeWidth="2.2" />
                <text
                  x={pt.x}
                  y={pt.y + 4.5}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {p?.avatar || p?.name?.slice(0, 1)?.toUpperCase() || '?'}
                </text>
                {!showVisor && (
                  <g transform={`translate(${labelPt.x}, ${labelPt.y})`}>
                    <rect
                      x={-pillW / 2}
                      y={-8}
                      width={pillW}
                      height={15}
                      rx={4}
                      fill="#faf6ec"
                      stroke="#1f2022"
                      strokeWidth="1.4"
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#1f2022"
                    >
                      {shortName}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

        {/* Active Player Wooden / Terracotta Needle */}
        {!hideMainNeedle && (
          <g>
            <line
              x1={CX + 2}
              y1={CY + 3}
              x2={needleTip.x + 2}
              y2={needleTip.y + 3}
              stroke="rgba(0,0,0,0.3)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <line
              x1={CX}
              y1={CY}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke="#c96a42"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <line
              x1={CX}
              y1={CY}
              x2={needleTip.x}
              y2={needleTip.y}
              stroke="#6b2e16"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            {/* Pivot cap */}
            <circle cx={CX} cy={CY} r="17" fill="#c96a42" stroke="#2b1e14" strokeWidth="3.5" />
            <circle cx={CX} cy={CY} r="7" fill="#d9a441" stroke="#2b1e14" strokeWidth="1.8" />
          </g>
        )}
        {hideMainNeedle && (
          <g>
            <circle cx={CX} cy={CY} r="17" fill="#c96a42" stroke="#2b1e14" strokeWidth="3.5" />
            <circle cx={CX} cy={CY} r="7" fill="#d9a441" stroke="#2b1e14" strokeWidth="1.8" />
          </g>
        )}

        {/* Base edge lip */}
        <rect
          x={CX - R_FRAME - 2}
          y={CY + 6}
          width={(R_FRAME + 2) * 2}
          height="10"
          rx="4"
          fill="#533622"
          stroke="#2b1e14"
          strokeWidth="2.5"
        />
      </svg>

      {/* Precision Nudge Controls */}
      {!disabled && onChange && (
        <div className="flex items-center gap-3 mt-3">
          <button
            type="button"
            onClick={() => {
              const next = Math.max(0, value - 1);
              onChange(next);
              audio.playTick(0.8);
            }}
            className="btn-stamp w-10 h-10 bg-[#f6efe1] text-[#1f2022] flex items-center justify-center"
            title="Nudge Left"
            aria-label="Nudge dial left"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
          </button>
          <span className="font-mono text-xl font-bold w-16 text-center text-[#1f2022] bg-[#f6efe1] px-2 py-1.5 rounded-md border-2 border-[#2b1e14] shadow-[2px_2px_0_#2b1e14]">
            {value}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = Math.min(100, value + 1);
              onChange(next);
              audio.playTick(1.2);
            }}
            className="btn-stamp w-10 h-10 bg-[#f6efe1] text-[#1f2022] flex items-center justify-center"
            title="Nudge Right"
            aria-label="Nudge dial right"
          >
            <ChevronRight className="w-5 h-5" strokeWidth={2.5} />
          </button>
        </div>
      )}
    </div>
  );
};
