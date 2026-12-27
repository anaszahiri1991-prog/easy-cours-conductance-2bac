import React from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Gauge,
  Pause,
  Play,
} from 'lucide-react';
import { FR } from '../i18n/translations';
import {
  CameraPreset,
  ConductanceMetrics,
  DockTab,
  SimulationParams,
  formatPeriodDuration,
} from '../types/simulation';
import { OscilloscopeTrace } from './OscilloscopeTrace';

interface ControlDockProps {
  params: SimulationParams;
  metrics: ConductanceMetrics;
  cycleFraction: number;
  activeTab: DockTab;
  cameraPreset: CameraPreset;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: DockTab) => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onUpdateParams: (patch: Partial<SimulationParams>) => void;
  onSnapHalfPeriod: (fraction: number) => void;
}

const FREQ_PRESETS = [
  { hz: 0.5, label: '0,5 Hz (T=2s)' },
  { hz: 2, label: '2 Hz (T=500ms)' },
  { hz: 50, label: '50 Hz (T=20ms)' },
  { hz: 250, label: '250 Hz (T=4ms)' },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  params,
  metrics,
  cycleFraction,
  activeTab,
  cameraPreset,
  isCollapsed,
  onToggleCollapse,
  onSelectTab,
  onSelectCamera,
  onUpdateParams,
  onSnapHalfPeriod,
}) => {
  const isFirstHalf = params.voltageMode === 'dc' || cycleFraction < 0.5;

  const statusText =
    params.voltageMode === 'dc' && metrics.isElectrolysisActive
      ? FR.statusElectrolysisActive
      : metrics.isElectrolysisActive
      ? FR.statusElectrolysisPartial
      : FR.statusElectrolysisAvoided;

  const phaseLabel =
    params.voltageMode === 'dc'
      ? FR.dcContinuousLabel
      : isFirstHalf
      ? FR.halfPeriodFirstLabel
      : FR.halfPeriodSecondLabel;

  const directionLabel =
    params.voltageMode === 'dc'
      ? FR.ionDirectionDc
      : isFirstHalf
      ? FR.ionDirectionFirst
      : FR.ionDirectionSecond;

  return (
    <div
      dir="ltr"
      className="fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 w-[min(1040px,96vw)] flex flex-col items-center pointer-events-none"
    >
      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto flex items-center gap-1.5 px-3.5 py-1 rounded-t-lg bg-slate-900/95 border border-b-0 border-slate-700/80 text-[11px] font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isCollapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{FR.showControls}</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{FR.hideControls}</span>
          </>
        )}
      </button>

      {/* Main Compact Dock Container */}
      <div
        className={`pointer-events-auto w-full rounded-xl bg-slate-900/95 border border-slate-700/80 shadow-2xl transition-all duration-200 ${
          isCollapsed
            ? 'opacity-0 translate-y-6 pointer-events-none max-h-0 overflow-hidden border-0'
            : 'opacity-100 translate-y-0 px-3 py-2.5'
        }`}
      >
        {/* Row 1: Compact Telemetry + Cycle Phase + Oscilloscope */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-800">
          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              {metrics.isElectrolysisActive ? (
                <AlertTriangle
                  className="w-3.5 h-3.5 text-amber-400 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span
                className={`truncate ${
                  metrics.isElectrolysisActive
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                {statusText}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className={`inline-flex items-center gap-1 font-mono-num font-semibold ${
                  params.voltageMode === 'dc'
                    ? 'text-amber-300'
                    : isFirstHalf
                    ? 'text-rose-300'
                    : 'text-sky-300'
                }`}
              >
                <ArrowLeftRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{phaseLabel}</span>
              </span>
              {params.voltageMode === 'ac' &&
                (cycleFraction < 0.08 ||
                  cycleFraction > 0.92 ||
                  Math.abs(cycleFraction - 0.5) < 0.08) && (
                  <span className="font-mono-num font-bold text-amber-300">
                    · {FR.repulsionMomentTag}
                  </span>
                )}
              <span className="text-slate-600" aria-hidden="true">
                |
              </span>
              <span className="font-mono-num text-slate-200">
                {directionLabel}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 text-[11px]">
              <div>
                <div className="text-[9.5px] text-slate-400">U</div>
                <div className="font-mono-num font-semibold text-sky-300">
                  {metrics.effectiveVoltageV.toFixed(1)}V
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-slate-400">I</div>
                <div className="font-mono-num font-semibold text-emerald-300">
                  {metrics.effectiveCurrentMa.toFixed(1)}mA
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-slate-400">G</div>
                <div className="font-mono-num font-semibold text-white">
                  {metrics.measuredConductanceMs.toFixed(2)}mS
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-slate-400">T</div>
                <div className="font-mono-num font-semibold text-amber-300">
                  {formatPeriodDuration(metrics.periodMs)}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-slate-400">T/2</div>
                <div className="font-mono-num font-semibold text-rose-300">
                  {formatPeriodDuration(metrics.halfPeriodMs)}
                </div>
              </div>
            </div>

            <OscilloscopeTrace
              voltageMode={params.voltageMode}
              frequencyHz={params.frequencyHz}
              amplitudeV={params.amplitudeV}
              conductanceMs={metrics.measuredConductanceMs}
              cycleFraction={cycleFraction}
              periodMs={metrics.periodMs}
              halfPeriodMs={metrics.halfPeriodMs}
              title={FR.oscilloscopeTitle}
            />
          </div>
        </div>

        {/* Row 2: Dock Tabs + Cycle Freeze / Playback */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-1.5">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800 overflow-x-auto">
            {(
              [
                ['electrolysis', FR.tabElectrolysis],
                ['geometry', FR.tabGeometry],
                ['species', FR.tabSpecies],
                ['theory', FR.tabTheory],
              ] as [DockTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {params.voltageMode === 'ac' && (
              <>
                <button
                  type="button"
                  onClick={() => onSnapHalfPeriod(0.25)}
                  className="px-2 py-1 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-700/70 text-rose-200 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  {FR.freezeFirstHalf}
                </button>
                <button
                  type="button"
                  onClick={() => onSnapHalfPeriod(0.75)}
                  className="px-2 py-1 rounded bg-sky-950/80 hover:bg-sky-900 border border-sky-700/70 text-sky-200 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  {FR.freezeSecondHalf}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateParams({ slowMotion: !params.slowMotion })
              }
              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                params.slowMotion
                  ? 'bg-amber-600/25 border-amber-500 text-amber-200'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Gauge className="w-3 h-3" aria-hidden="true" />
              <span>{FR.slowMotion}</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateParams({ isPlaying: !params.isPlaying })}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              {params.isPlaying ? (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>{FR.pause}</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>{FR.play}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Row 3: Active Tab Controls */}
        {activeTab === 'electrolysis' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center pt-1">
            {/* Column 1: AC GBF vs DC + Visual Toggles */}
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => onUpdateParams({ voltageMode: 'ac' })}
                  className={`py-1 px-2 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    params.voltageMode === 'ac'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {FR.modeAcGbf}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateParams({ voltageMode: 'dc' })}
                  className={`py-1 px-2 rounded text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    params.voltageMode === 'dc'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {FR.modeDc}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-300">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.showFieldLines}
                    onChange={(e) =>
                      onUpdateParams({ showFieldLines: e.target.checked })
                    }
                    className="accent-sky-500"
                  />
                  <span>{FR.fieldLinesLabel}</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.showIonTrails}
                    onChange={(e) =>
                      onUpdateParams({ showIonTrails: e.target.checked })
                    }
                    className="accent-sky-500"
                  />
                  <span>{FR.ionTrailsLabel}</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.showLabels3D}
                    onChange={(e) =>
                      onUpdateParams({ showLabels3D: e.target.checked })
                    }
                    className="accent-sky-500"
                  />
                  <span>{FR.labels3dLabel}</span>
                </label>
              </div>
            </div>

            {/* Column 2: Frequency Presets + Slider */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{FR.frequencyLabel}</span>
                <span className="font-mono-num font-semibold text-sky-300">
                  {params.voltageMode === 'dc'
                    ? '0 Hz'
                    : `${
                        params.frequencyHz >= 10
                          ? params.frequencyHz.toFixed(0)
                          : params.frequencyHz.toFixed(1)
                      } Hz`}
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={500}
                step={0.5}
                disabled={params.voltageMode === 'dc'}
                value={params.frequencyHz}
                onChange={(e) =>
                  onUpdateParams({ frequencyHz: Number(e.target.value) })
                }
                className="lab-slider w-full disabled:opacity-40"
              />
              <div className="flex flex-wrap gap-1">
                {FREQ_PRESETS.map((fp) => (
                  <button
                    key={fp.hz}
                    type="button"
                    disabled={params.voltageMode === 'dc'}
                    onClick={() =>
                      onUpdateParams({
                        voltageMode: 'ac',
                        frequencyHz: fp.hz,
                        isPlaying: true,
                      })
                    }
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num border transition-colors cursor-pointer disabled:opacity-40 ${
                      Math.abs(params.frequencyHz - fp.hz) < 0.25 &&
                      params.voltageMode === 'ac'
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {fp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Column 3: Amplitude + Camera Presets */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{FR.amplitudeLabel}</span>
                <span className="font-mono-num font-semibold text-slate-100">
                  {params.amplitudeV.toFixed(1)} V
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={params.amplitudeV}
                onChange={(e) =>
                  onUpdateParams({ amplitudeV: Number(e.target.value) })
                }
                className="lab-slider w-full"
              />
              <div className="flex flex-wrap items-center gap-1">
                <Eye className="w-3 h-3 text-slate-400 mr-0.5" aria-hidden="true" />
                {(
                  [
                    ['overview', FR.camOverview],
                    ['plates', FR.camPlates],
                    ['top', FR.camTop],
                  ] as [CameraPreset, string][]
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSelectCamera(preset)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      cameraPreset === preset
                        ? 'bg-slate-700 border-sky-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'geometry' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{FR.distanceLabel}</span>
                <span className="font-mono-num font-semibold text-sky-300">
                  {params.plateDistanceCm.toFixed(1)} cm
                </span>
              </div>
              <input
                type="range"
                min={1.0}
                max={5.0}
                step={0.2}
                value={params.plateDistanceCm}
                onChange={(e) =>
                  onUpdateParams({ plateDistanceCm: Number(e.target.value) })
                }
                className="lab-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{FR.surfaceLabel}</span>
                <span className="font-mono-num font-semibold text-sky-300">
                  {params.immersedAreaCm2.toFixed(1)} cm²
                </span>
              </div>
              <input
                type="range"
                min={2.0}
                max={10.0}
                step={0.5}
                value={params.immersedAreaCm2}
                onChange={(e) =>
                  onUpdateParams({ immersedAreaCm2: Number(e.target.value) })
                }
                className="lab-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{FR.concentrationLabel}</span>
                <span className="font-mono-num font-semibold text-sky-300">
                  {params.concentrationMmolL.toFixed(0)} mmol/L
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={params.concentrationMmolL}
                onChange={(e) =>
                  onUpdateParams({
                    concentrationMmolL: Number(e.target.value),
                  })
                }
                className="lab-slider w-full"
              />
            </div>
          </div>
        )}

        {activeTab === 'species' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdateParams({ solutionType: 'nacl' })}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  params.solutionType === 'nacl'
                    ? 'bg-sky-600/25 border-sky-500 text-sky-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {FR.solNaCl}
              </button>
              <button
                type="button"
                onClick={() => onUpdateParams({ solutionType: 'naoh' })}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  params.solutionType === 'naoh'
                    ? 'bg-emerald-600/25 border-emerald-500 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {FR.solNaOH}
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span>
                λ(Na⁺) = <strong className="font-mono-num text-red-400">5,01</strong>
              </span>
              <span>
                λ({params.solutionType === 'naoh' ? 'HO⁻' : 'Cl⁻'}) ={' '}
                <strong
                  className={`font-mono-num ${
                    params.solutionType === 'naoh'
                      ? 'text-emerald-300'
                      : 'text-white'
                  }`}
                >
                  {metrics.anionLambda.toFixed(2)}
                </strong>{' '}
                mS·m²/mol
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateParams({
                    concentrationMmolL: 5,
                    voltageMode: 'ac',
                    frequencyHz: 150,
                  })
                }
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 transition-colors cursor-pointer"
              >
                {FR.equalConcPreset}
              </button>
            </div>
          </div>
        )}

        {activeTab === 'theory' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-32 overflow-y-auto pt-1 pr-1">
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <h3 className="text-[11px] font-semibold text-sky-300 mb-0.5">
                {FR.theoryTitle1}
              </h3>
              <p className="text-[11px] text-slate-300 leading-snug">
                {FR.theoryBody1}
              </p>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <h3 className="text-[11px] font-semibold text-rose-300 mb-0.5">
                {FR.theoryTitle2}
              </h3>
              <p className="text-[11px] text-slate-300 leading-snug">
                {FR.theoryBody2}
              </p>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <h3 className="text-[11px] font-semibold text-emerald-300 mb-0.5">
                {FR.theoryTitle3}
              </h3>
              <p className="text-[11px] text-slate-300 leading-snug">
                {FR.theoryBody3}
              </p>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <h3 className="text-[11px] font-semibold text-slate-100 mb-0.5">
                {FR.theoryTitle4}
              </h3>
              <p className="text-[11px] text-slate-300 leading-snug">
                {FR.theoryBody4}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
