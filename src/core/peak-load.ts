import type {Assumptions, PlanInputs} from './types';
import {dailyPrompts, tokenProfileFor} from './volume';

const SECONDS_PER_HOUR = 3600;

/** Load in the busiest hour of a working day. */
export interface PeakLoad {
  readonly requestsPerSecond: number;
  readonly outputTokensPerSecond: number;
  /** Output tokens a second with the burst factor applied; used for sizing. */
  readonly burstOutputTokensPerSecond: number;
}

/** peak RPS = E x a x p x h / 3600. */
export function peakLoad(
  inputs: PlanInputs,
  assumptions: Assumptions,
  usageMultiplier = 1,
): PeakLoad {
  const requestsPerSecond =
    (dailyPrompts(inputs, usageMultiplier) * inputs.busiestHourShare) /
    SECONDS_PER_HOUR;
  const outputTokensPerSecond =
    requestsPerSecond * tokenProfileFor(inputs, assumptions).tokensOutPerPrompt;
  return {
    requestsPerSecond,
    outputTokensPerSecond,
    burstOutputTokensPerSecond: outputTokensPerSecond * inputs.burstFactor,
  };
}
