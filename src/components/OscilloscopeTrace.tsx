import React from 'react';
import { VoltageMode, formatPeriodDuration } from '../types/simulation';

interface OscilloscopeTraceProps {
  voltageMode: VoltageMode;
  frequencyHz: number;
  amplitudeV: number;
  conductanceMs: number;
  cycleFraction: number;
  periodMs: number;
  halfPeriodMs: number;
  title: string;
}

export const OscilloscopeTrace: React.FC<OscilloscopeTraceProps> = ({
  voltageMode,
  amplitudeV,
  conductanceMs,
  cycleFraction,
  periodMs,
  halfPeriodMs,
  title,
}) => {
  const width = 215;
  const height = 56;
  const padX = 10;
  const plotW = width - padX * 2;
  const midY = 26;

  const uAmpPx = (amplitudeV / 12) * 16;
  const iNorm = Math.min(1, (amplitudeV * conductanceMs) / 65);
  const iAmpPx = Math.max(3, iNorm * 15);

  const buildSinglePeriodPath = (ampPx: number) => {
    const pts: string[] = [];
    const steps = 60;
    for (let s = 0; s <= steps; s++) {
      const frac = s / steps;
      const x = (padX + frac * plotW).toFixed(1);
      const y =
        voltageMode === 'ac'
          ? (midY - Math.sin(frac * Math.PI * 2) * ampPx).toFixed(1)
          : (midY - ampPx * 0.78).toFixed(1);
      pts.push(`${s === 0 ? 'M' : 'L'}${x},${y}`);
    }
    return pts.join(' ');
  };

  const cursorX = padX + cycleFraction * plotW;
  const cursorU_Y =
    voltageMode === 'ac'
      ? midY - Math.sin(cycleFraction * Math.PI * 2) * uAmpPx
      : midY - uAmpPx * 0.78;
  const isFirstHalf = voltageMode === 'dc' || cycleFraction < 0.5;

  return (
    <div
      className="flex items-center gap-2 px-2 py-1 rounded-md bg-slate-950 border border-slate-800 shrink-0"
      title={title}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block"
        aria-label={title}
      >
        {voltageMode === 'ac' && (
          <>
            <rect
              x={padX}
              y={4}
              width={plotW / 2}
              height={39}
              fill={
                isFirstHalf
                  ? 'rgba(248, 113, 113, 0.14)'
                  : 'rgba(248, 113, 113, 0.04)'
              }
            />
            <rect
              x={padX + plotW / 2}
              y={4}
              width={plotW / 2}
              height={39}
              fill={
                !isFirstHalf
                  ? 'rgba(56, 189, 248, 0.14)'
                  : 'rgba(56, 189, 248, 0.04)'
              }
            />
          </>
        )}

        <line
          x1={padX}
          y1={midY}
          x2={padX + plotW}
          y2={midY}
          stroke="#334155"
          strokeWidth="1"
        />
        <line
          x1={padX + plotW / 2}
          y1={4}
          x2={padX + plotW / 2}
          y2={43}
          stroke="#475569"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
        <line
          x1={padX + plotW}
          y1={4}
          x2={padX + plotW}
          y2={43}
          stroke="#475569"
          strokeWidth="1"
          strokeDasharray="2 2"
        />

        {voltageMode === 'ac' ? (
          <>
            <text
              x={padX + plotW * 0.25}
              y={11}
              textAnchor="middle"
              fill={isFirstHalf ? '#fca5a5' : '#64748b'}
              fontSize="7.5"
              fontFamily="IBM Plex Mono, monospace"
              fontWeight="600"
            >
              0 → T/2 (+)
            </text>
            <text
              x={padX + plotW * 0.75}
              y={11}
              textAnchor="middle"
              fill={!isFirstHalf ? '#7dd3fc' : '#64748b'}
              fontSize="7.5"
              fontFamily="IBM Plex Mono, monospace"
              fontWeight="600"
            >
              T/2 → T (−)
            </text>
          </>
        ) : (
          <text
            x={padX + plotW * 0.5}
            y={11}
            textAnchor="middle"
            fill="#fbbf24"
            fontSize="7.5"
            fontFamily="IBM Plex Mono, monospace"
            fontWeight="600"
          >
            Tension Continue U &gt; 0
          </text>
        )}

        <path
          d={buildSinglePeriodPath(uAmpPx)}
          fill="none"
          stroke={voltageMode === 'ac' ? '#38bdf8' : '#f59e0b'}
          strokeWidth="1.8"
        />
        <path
          d={buildSinglePeriodPath(iAmpPx)}
          fill="none"
          stroke="#34d399"
          strokeWidth="1.3"
          strokeDasharray="3 2"
        />

        {voltageMode === 'ac' && (
          <>
            <line
              x1={cursorX}
              y1={4}
              x2={cursorX}
              y2={43}
              stroke="#e2e8f0"
              strokeWidth="1"
              opacity="0.75"
            />
            {/* Highlight repulsion inversion flash near 0, T/2, or T */}
            {(cycleFraction < 0.06 ||
              cycleFraction > 0.94 ||
              Math.abs(cycleFraction - 0.5) < 0.06) && (
              <circle
                cx={cursorX}
                cy={midY}
                r={5.5}
                fill="none"
                stroke="#fde047"
                strokeWidth="1.5"
              />
            )}
            <circle
              cx={cursorX}
              cy={cursorU_Y}
              r={3}
              fill={isFirstHalf ? '#f87171' : '#38bdf8'}
              stroke="#ffffff"
              strokeWidth="1"
            />
          </>
        )}

        <text
          x={padX}
          y={53}
          textAnchor="start"
          fill="#94a3b8"
          fontSize="7.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          0
        </text>
        <text
          x={padX + plotW / 2}
          y={53}
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize="7.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          {voltageMode === 'ac'
            ? `T/2 (${formatPeriodDuration(halfPeriodMs)})`
            : 't'}
        </text>
        <text
          x={padX + plotW}
          y={53}
          textAnchor="end"
          fill="#cbd5e1"
          fontSize="7.5"
          fontFamily="IBM Plex Mono, monospace"
        >
          {voltageMode === 'ac' ? `T (${formatPeriodDuration(periodMs)})` : '∞'}
        </text>
      </svg>

      <div className="flex flex-col gap-0.5 text-[9.5px] leading-tight font-mono-num text-slate-400">
        <span className={voltageMode === 'ac' ? 'text-sky-400' : 'text-amber-400'}>
          u(t)
        </span>
        <span className="text-emerald-400">i(t)</span>
      </div>
    </div>
  );
};
