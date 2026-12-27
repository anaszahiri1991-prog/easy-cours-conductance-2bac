import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ControlDock } from './components/ControlDock';
import { FR } from './i18n/translations';
import {
  ConductivityScene,
  LiveTelemetrySnapshot,
} from './three/ConductivityScene';
import {
  CameraPreset,
  DockTab,
  SimulationParams,
  computeConductanceMetrics,
} from './types/simulation';

const DEFAULT_PARAMS: SimulationParams = {
  voltageMode: 'ac',
  frequencyHz: 2,
  amplitudeV: 6.0,
  plateDistanceCm: 2.6,
  immersedAreaCm2: 6.5,
  concentrationMmolL: 5,
  solutionType: 'nacl',
  isPlaying: true,
  slowMotion: false,
  showFieldLines: true,
  showIonTrails: true,
  showLabels3D: true,
};

export default function App() {
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [activeTab, setActiveTab] = useState<DockTab>('electrolysis');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [telemetry, setTelemetry] = useState<LiveTelemetrySnapshot>(() => ({
    instantVoltageV: 0,
    instantCurrentMa: 0,
    phaseRad: 0,
    cycleFraction: 0.25,
    metrics: computeConductanceMetrics(DEFAULT_PARAMS),
  }));

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ConductivityScene | null>(null);

  useEffect(() => {
    document.documentElement.lang = 'fr';
    document.documentElement.dir = 'ltr';
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new ConductivityScene(
      mount,
      DEFAULT_PARAMS,
      (snap) => setTelemetry(snap),
      (lost) => setContextLost(lost)
    );
    sceneRef.current = engine;

    return () => {
      engine.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateParams(params);
  }, [params]);

  const handleUpdateParams = useCallback((patch: Partial<SimulationParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const handleSnapHalfPeriod = useCallback((fraction: number) => {
    setParams((prev) => ({ ...prev, voltageMode: 'ac', isPlaying: false }));
    sceneRef.current?.setCycleFraction(fraction);
  }, []);

  const handleReset = useCallback(() => {
    setParams(DEFAULT_PARAMS);
    setCameraPreset('overview');
    sceneRef.current?.setCameraPreset('overview');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h') {
        setIsCollapsed((c) => !c);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setParams((prev) => ({ ...prev, isPlaying: !prev.isPlaying }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleNavJump = useCallback(
    (section: 'overview' | 'cycle' | 'factors' | 'species') => {
      setIsCollapsed(false);
      if (section === 'overview') {
        handleSelectCamera('overview');
        setActiveTab('electrolysis');
      } else if (section === 'cycle') {
        handleSelectCamera('plates');
        setActiveTab('electrolysis');
      } else if (section === 'factors') {
        handleSelectCamera('overview');
        setActiveTab('geometry');
      } else if (section === 'species') {
        handleSelectCamera('plates');
        setActiveTab('species');
      }
    },
    [handleSelectCamera]
  );

  const metrics = useMemo(() => computeConductanceMetrics(params), [params]);

  return (
    <div className="relative w-screen h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* Dedicated Three.js Canvas Mount Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label={FR.appTitle}
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/95 text-center p-6">
          <p className="text-base font-semibold text-slate-100">
            {FR.appTitle}
          </p>
          <p className="text-sm text-slate-400 mt-2">
            Le contexte WebGL a été suspendu, restauration en cours...
          </p>
        </div>
      )}

      {/* Top Bar Contract: 3 Zones (Brand — 4 Single-line Links — 1 Primary Action) */}
      <header
        dir="ltr"
        className="fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-8 px-5 py-3 bg-slate-950/90 border-b border-slate-800/90"
      >
        <span className="font-display text-base md:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          {FR.appTitle}
        </span>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={() => handleNavJump('overview')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {FR.navOverview}
          </button>
          <button
            type="button"
            onClick={() => handleNavJump('cycle')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'electrolysis' ? 'text-sky-400' : ''
            }`}
          >
            {FR.navCycle}
          </button>
          <button
            type="button"
            onClick={() => handleNavJump('factors')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'geometry' ? 'text-sky-400' : ''
            }`}
          >
            {FR.navFactors}
          </button>
          <button
            type="button"
            onClick={() => handleNavJump('species')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'species' ? 'text-sky-400' : ''
            }`}
          >
            {FR.navSpecies}
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-300"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{FR.headerResetAction}</span>
          </button>
        </div>
      </header>

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        params={params}
        metrics={metrics}
        cycleFraction={telemetry.cycleFraction}
        activeTab={activeTab}
        cameraPreset={cameraPreset}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((c) => !c)}
        onSelectTab={setActiveTab}
        onSelectCamera={handleSelectCamera}
        onUpdateParams={handleUpdateParams}
        onSnapHalfPeriod={handleSnapHalfPeriod}
      />
    </div>
  );
}
