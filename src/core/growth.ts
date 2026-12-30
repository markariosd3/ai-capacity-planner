import {
  cloudMonthlyUsd,
  gpusNeeded,
  gpusPerReplica,
  selfHostedMonthlyUsd,
} from './cost';
import {peakLoad} from './peak-load';
import {
  MODEL_SIZES,
  type Assumptions,
  type ModelSize,
  type PlanInputs,
} from './types';
import {monthlyVolume} from './volume';

/** 1x to 10x in half steps. */
export const GROWTH_CURVE_MULTIPLIERS: readonly number[] = Object.freeze(
  Array.from({length: 19}, (_, i) => 1 + i / 2),
);

/** Cost of one model size at one level of usage. */
export interface SizeCost {
  readonly size: ModelSize;
  readonly cloudMonthlyUsd: number;
  readonly selfHostedGpus: number;
  /** GPUs one copy of the model needs; GPUs are bought in these steps. */
  readonly gpusPerReplica: number;
  readonly selfHostedMonthlyUsd: number;
}

export interface GrowthPoint {
  readonly multiplier: number;
  readonly requestsPerSecond: number;
  readonly sizes: readonly SizeCost[];
}

type PerSize<T> = Readonly<Record<ModelSize, T>>;

export interface GrowthCurve {
  readonly points: readonly GrowthPoint[];
  /** First multiplier where self-hosting costs less, or null if never. */
  readonly selfHostingCheaperFrom: PerSize<number | null>;
  /** First multiplier where a size needs more GPUs than one server holds. */
  readonly outgrowsServerAt: PerSize<number | null>;
}

/** Cloud and self-hosted cost for every size at one usage multiplier. */
export function costAllSizes(
  inputs: PlanInputs,
  assumptions: Assumptions,
  multiplier: number,
): SizeCost[] {
  const volume = monthlyVolume(inputs, assumptions, multiplier);
  const load = peakLoad(inputs, assumptions, multiplier);
  return MODEL_SIZES.map((size) => {
    const model = assumptions.modelSizes[size];
    const gpus = gpusNeeded(
      load.burstOutputTokensPerSecond,
      model,
      assumptions,
    );
    return {
      size,
      cloudMonthlyUsd: cloudMonthlyUsd(volume, model),
      selfHostedGpus: gpus,
      gpusPerReplica: gpusPerReplica(model, assumptions),
      selfHostedMonthlyUsd: selfHostedMonthlyUsd(gpus, model, assumptions),
    };
  });
}

function firstMultiplierWhere(
  points: readonly GrowthPoint[],
  test: (cost: SizeCost) => boolean,
): PerSize<number | null> {
  const find = (size: ModelSize): number | null => {
    const point = points.find((p) =>
      p.sizes.some((s) => s.size === size && test(s)),
    );
    return point?.multiplier ?? null;
  };
  return {small: find('small'), medium: find('medium'), large: find('large')};
}

/** Cost and load as usage grows, with the points where the picture changes. */
export function growthCurve(
  inputs: PlanInputs,
  assumptions: Assumptions,
  multipliers: readonly number[] = GROWTH_CURVE_MULTIPLIERS,
): GrowthCurve {
  const points = multipliers.map((multiplier) => ({
    multiplier,
    requestsPerSecond: peakLoad(inputs, assumptions, multiplier)
      .requestsPerSecond,
    sizes: costAllSizes(inputs, assumptions, multiplier),
  }));
  return {
    points,
    selfHostingCheaperFrom: firstMultiplierWhere(
      points,
      (s) => s.selfHostedMonthlyUsd < s.cloudMonthlyUsd,
    ),
    outgrowsServerAt: firstMultiplierWhere(
      points,
      (s) => s.selfHostedGpus > assumptions.gpusPerServer,
    ),
  };
}
