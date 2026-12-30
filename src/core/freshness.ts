import {
  MODEL_SIZES,
  WORK_TYPES,
  type Assumptions,
  type ModelSizeAssumptions,
  type WorkTypeAssumptions,
} from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface StaleSource {
  readonly id: string;
  readonly label: string;
  readonly checked: string;
  readonly ageDays: number;
}

/** How current the figures behind a plan are on a given day. */
export interface Freshness {
  readonly today: string;
  readonly maxAgeDays: number;
  /** The earliest day any source was checked, or null with no sources. */
  readonly oldestCheck: string | null;
  /** True when any source was checked more than maxAgeDays ago. */
  readonly stale: boolean;
  readonly staleSources: readonly StaleSource[];
  /** Figures no source backs: estimates someone chose, not vendor figures. */
  readonly estimatedFields: readonly string[];
}

const TOP_LEVEL_FIGURES = [
  'hoursPerMonth',
  'contextFillLimit',
  'gpusPerServer',
  'spareGpus',
  'gpuMemoryGb',
  'multiGpuOverhead',
] as const satisfies readonly (keyof Assumptions)[];

const WORK_TYPE_FIGURES = [
  'tokensInPerPrompt',
  'tokensOutPerPrompt',
] as const satisfies readonly (keyof WorkTypeAssumptions)[];

export const MODEL_SIZE_FIGURES = [
  'inputUsdPerMillionTokens',
  'outputUsdPerMillionTokens',
  'contextWindowTokens',
  'outputTokensPerSecondPerGpu',
  'gpuUsdPerHour',
  'modelMemoryGb',
] as const satisfies readonly (keyof ModelSizeAssumptions)[];

/** Dotted path of every number the calculation reads. */
export function figurePaths(): string[] {
  return [
    ...TOP_LEVEL_FIGURES,
    ...WORK_TYPES.flatMap((t) =>
      WORK_TYPE_FIGURES.map((f) => `workTypes.${t}.${f}`),
    ),
    ...MODEL_SIZES.flatMap((s) =>
      MODEL_SIZE_FIGURES.map((f) => `modelSizes.${s}.${f}`),
    ),
  ];
}

/** YYYY-MM-DD of a moment, in UTC. */
export function isoDay(moment: Date): string {
  return moment.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

/** Which sources are older than allowed on `now`, and which figures are estimates. */
export function freshness(assumptions: Assumptions, now: Date): Freshness {
  const today = isoDay(now);
  const checks = assumptions.sources.map((s) => s.checked).sort();
  const staleSources = assumptions.sources
    .map((s) => ({
      id: s.id,
      label: s.label,
      checked: s.checked,
      ageDays: daysBetween(s.checked, today),
    }))
    .filter((s) => s.ageDays > assumptions.maxAgeDays);
  const covered = new Set(assumptions.sources.flatMap((s) => s.covers));
  return {
    today,
    maxAgeDays: assumptions.maxAgeDays,
    oldestCheck: checks[0] ?? null,
    stale: staleSources.length > 0,
    staleSources,
    estimatedFields: figurePaths().filter((path) => !covered.has(path)),
  };
}
