import type {Assumptions, ModelSizeAssumptions} from './types';
import type {MonthlyVolume} from './volume';

const TOKENS_PER_MILLION = 1_000_000;

/** Tokens in x input price + tokens out x output price. */
export function cloudMonthlyUsd(
  volume: MonthlyVolume,
  size: ModelSizeAssumptions,
): number {
  return (
    (volume.tokensInPerMonth * size.inputUsdPerMillionTokens +
      volume.tokensOutPerMonth * size.outputUsdPerMillionTokens) /
    TOKENS_PER_MILLION
  );
}

/** GPUs one copy of the model needs: its memory / one GPU's, rounded up. */
export function gpusPerReplica(
  size: ModelSizeAssumptions,
  assumptions: Assumptions,
): number {
  return Math.max(1, Math.ceil(size.modelMemoryGb / assumptions.gpuMemoryGb));
}

/**
 * Output tokens a second from one copy: GPUs x per-GPU throughput, less the
 * share lost to GPUs talking to each other when a copy spans more than one.
 */
export function replicaOutputTokensPerSecond(
  size: ModelSizeAssumptions,
  assumptions: Assumptions,
): number {
  const gpus = gpusPerReplica(size, assumptions);
  const efficiency = gpus > 1 ? 1 - assumptions.multiGpuOverhead : 1;
  return gpus * size.outputTokensPerSecondPerGpu * efficiency;
}

/**
 * GPUs to carry the load, in whole copies of the model: load / one copy's
 * throughput, rounded up, plus enough whole copies to hold the spare GPUs.
 * No load needs no GPUs.
 */
export function gpusNeeded(
  outputTokensPerSecond: number,
  size: ModelSizeAssumptions,
  assumptions: Assumptions,
): number {
  if (outputTokensPerSecond <= 0) {
    return 0;
  }
  const perCopy = gpusPerReplica(size, assumptions);
  const copies = Math.ceil(
    outputTokensPerSecond / replicaOutputTokensPerSecond(size, assumptions),
  );
  const spareCopies = Math.ceil(assumptions.spareGpus / perCopy);
  return (copies + spareCopies) * perCopy;
}

/** GPUs x hourly rate x hours a month; self-hosted GPUs run all month. */
export function selfHostedMonthlyUsd(
  gpus: number,
  size: ModelSizeAssumptions,
  assumptions: Assumptions,
): number {
  return gpus * size.gpuUsdPerHour * assumptions.hoursPerMonth;
}
