export type VoltageMode = 'ac' | 'dc';

export type SolutionType = 'nacl' | 'naoh';

export type CameraPreset = 'overview' | 'plates' | 'top';

export type DockTab = 'electrolysis' | 'geometry' | 'species' | 'theory';

export interface SimulationParams {
  voltageMode: VoltageMode;
  frequencyHz: number;
  amplitudeV: number;
  plateDistanceCm: number;
  immersedAreaCm2: number;
  concentrationMmolL: number;
  solutionType: SolutionType;
  isPlaying: boolean;
  slowMotion: boolean;
  showFieldLines: boolean;
  showIonTrails: boolean;
  showLabels3D: boolean;
}

export interface ConductanceMetrics {
  /** Conductivity sigma in mS/m */
  conductivityMsPerM: number;
  /** True ohmic conductance G = sigma * S / L in mS */
  idealConductanceMs: number;
  /** Apparent measured conductance G_meas = I / U in mS */
  measuredConductanceMs: number;
  /** Resistance R = 1 / G_meas in Ohms */
  resistanceOhm: number;
  /** Effective voltage U_rms (AC) or U_dc (DC) in Volts */
  effectiveVoltageV: number;
  /** Effective current I_rms or I_dc in mA */
  effectiveCurrentMa: number;
  /** Period T in milliseconds (Infinity in DC) */
  periodMs: number;
  /** Half-period T/2 in milliseconds (Infinity in DC) */
  halfPeriodMs: number;
  /** Electrolysis intensity 0..1 */
  electrolysisIntensity: number;
  /** Whether electrolysis is actively occurring */
  isElectrolysisActive: boolean;
  /** Cation molar ionic conductivity (mS·m²/mol) */
  cationLambda: number;
  /** Anion molar ionic conductivity (mS·m²/mol) */
  anionLambda: number;
}

export const LAMBDA_NA = 5.01;
export const LAMBDA_CL = 7.63;
export const LAMBDA_HO = 19.8;

export function formatPeriodDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '∞';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms >= 10) return `${ms.toFixed(1)} ms`;
  return `${ms.toFixed(2)} ms`;
}

export function computeConductanceMetrics(
  params: SimulationParams
): ConductanceMetrics {
  const cationLambda = LAMBDA_NA;
  const anionLambda = params.solutionType === 'nacl' ? LAMBDA_CL : LAMBDA_HO;

  const conductivityMsPerM =
    (cationLambda + anionLambda) * params.concentrationMmolL;

  const cellConstantM =
    (params.immersedAreaCm2 / params.plateDistanceCm) * 0.01;
  const idealConductanceMs = conductivityMsPerM * cellConstantM;

  let electrolysisIntensity = 0;
  let distortionFactor = 1.0;

  if (params.voltageMode === 'dc') {
    const overpotential = Math.max(0, params.amplitudeV - 1.1);
    electrolysisIntensity = Math.min(1, overpotential / 4.5);
    distortionFactor = 1 - 0.36 * electrolysisIntensity;
  } else {
    if (params.frequencyHz < 6) {
      const lowFreqFactor = Math.max(0, (6 - params.frequencyHz) / 5.5);
      const overpotential = Math.max(0, params.amplitudeV - 1.5);
      electrolysisIntensity = Math.min(
        0.55,
        lowFreqFactor * 0.55 * Math.min(1, overpotential / 4)
      );
      distortionFactor = 1 - 0.16 * electrolysisIntensity;
    } else {
      electrolysisIntensity = 0;
      distortionFactor = 1.0;
    }
  }

  const effectiveVoltageV =
    params.voltageMode === 'ac'
      ? params.amplitudeV / Math.SQRT2
      : params.amplitudeV;

  const measuredConductanceMs = Math.max(
    0.05,
    idealConductanceMs * distortionFactor
  );
  const effectiveCurrentMa = measuredConductanceMs * effectiveVoltageV;
  const resistanceOhm = 1000 / measuredConductanceMs;

  const periodMs =
    params.voltageMode === 'ac' ? 1000 / params.frequencyHz : Infinity;
  const halfPeriodMs =
    params.voltageMode === 'ac' ? periodMs / 2 : Infinity;

  return {
    conductivityMsPerM,
    idealConductanceMs,
    measuredConductanceMs,
    resistanceOhm,
    effectiveVoltageV,
    effectiveCurrentMa,
    periodMs,
    halfPeriodMs,
    electrolysisIntensity,
    isElectrolysisActive: electrolysisIntensity > 0.05,
    cationLambda,
    anionLambda,
  };
}
