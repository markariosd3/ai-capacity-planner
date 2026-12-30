import {formatCount, formatPercent, formatRate, formatUsd} from './format';
import {freshness, type Freshness} from './freshness';
import {costAllSizes, growthCurve, type GrowthCurve} from './growth';
import {recommendModelSize, type DecidedBy} from './model-size';
import {peakLoad, type PeakLoad} from './peak-load';
import type {Assumptions, Hosting, ModelSize, PlanInputs} from './types';
import {monthlyVolume, tokenProfileFor, type MonthlyVolume} from './volume';

export interface SelfHostedCost {
  readonly gpus: number;
  /** GPUs one copy of the model needs. */
  readonly gpusPerReplica: number;
  readonly monthlyUsd: number;
}

export interface SizePlan {
  readonly size: ModelSize;
  readonly label: string;
  /** Null when only self-hosting was asked for. */
  readonly cloudMonthlyUsd: number | null;
  /** Null when only the cloud was asked for. */
  readonly selfHosted: SelfHostedCost | null;
}

export interface Scenario {
  readonly multiplier: number;
  readonly volume: MonthlyVolume;
  readonly peakLoad: PeakLoad;
  readonly sizes: readonly SizePlan[];
}

export type Recommendation =
  | {
      readonly fits: true;
      readonly size: ModelSize;
      readonly decidedBy: DecidedBy;
      readonly reason: string;
    }
  | {
      readonly fits: false;
      readonly decidedBy: 'context-window';
      readonly reason: string;
    };

/** Everything the planner works out for one set of inputs. */
export interface Plan {
  readonly isEstimate: true;
  readonly data: {
    readonly asOf: string;
    readonly version: string;
    readonly status: Assumptions['status'];
    readonly freshness: Freshness;
  };
  readonly inputs: PlanInputs;
  readonly volume: MonthlyVolume;
  readonly peakLoad: PeakLoad;
  readonly recommendation: Recommendation;
  /** Costs at 1x usage. */
  readonly sizes: readonly SizePlan[];
  /** Costs at each of the inputs' growth multipliers. */
  readonly scenarios: readonly Scenario[];
  readonly growth: GrowthCurve;
  readonly summary: string;
}

function wantsCloud(hosting: Hosting): boolean {
  return hosting !== 'self-hosted';
}

function wantsSelfHosted(hosting: Hosting): boolean {
  return hosting !== 'cloud';
}

function planSizes(
  inputs: PlanInputs,
  assumptions: Assumptions,
  multiplier: number,
): SizePlan[] {
  return costAllSizes(inputs, assumptions, multiplier).map((cost) => ({
    size: cost.size,
    label: assumptions.modelSizes[cost.size].label,
    cloudMonthlyUsd: wantsCloud(inputs.hosting) ? cost.cloudMonthlyUsd : null,
    selfHosted: wantsSelfHosted(inputs.hosting)
      ? {
          gpus: cost.selfHostedGpus,
          gpusPerReplica: cost.gpusPerReplica,
          monthlyUsd: cost.selfHostedMonthlyUsd,
        }
      : null,
  }));
}

function recommend(
  inputs: PlanInputs,
  assumptions: Assumptions,
): Recommendation {
  const tokens = tokenProfileFor(inputs, assumptions);
  const work = assumptions.workTypes[inputs.workType];
  const promptTokens = formatCount(
    tokens.tokensInPerPrompt + tokens.tokensOutPerPrompt,
  );
  const result = recommendModelSize(inputs.workType, tokens, assumptions);
  if (!result.fits) {
    return {
      ...result,
      reason:
        `A prompt and answer of ${promptTokens} tokens is more than ` +
        `${formatPercent(assumptions.contextFillLimit)} of every model's ` +
        'context window.',
    };
  }
  const label = assumptions.modelSizes[result.size].label;
  const reasons: Record<DecidedBy, string> = {
    'smallest-size':
      `${work.label} fits the smallest size: ${label} meets its quality ` +
      `tier and its ${promptTokens}-token prompts fit the context window.`,
    'quality-tier': `${work.label} needs at least a ${label} model (quality tier).`,
    'context-window':
      `Prompts of ${promptTokens} tokens need the larger context window of ` +
      `a ${label} model.`,
  };
  return {...result, reason: reasons[result.decidedBy]};
}

function scenario(
  inputs: PlanInputs,
  assumptions: Assumptions,
  multiplier: number,
): Scenario {
  return {
    multiplier,
    volume: monthlyVolume(inputs, assumptions, multiplier),
    peakLoad: peakLoad(inputs, assumptions, multiplier),
    sizes: planSizes(inputs, assumptions, multiplier),
  };
}

function costPhrase(sizePlan: SizePlan | undefined): string {
  if (sizePlan?.cloudMonthlyUsd != null) {
    return `${formatUsd(sizePlan.cloudMonthlyUsd)} a month on a cloud API`;
  }
  if (sizePlan?.selfHosted) {
    const {monthlyUsd, gpus} = sizePlan.selfHosted;
    return `${formatUsd(monthlyUsd)} a month self-hosted on ${gpus} GPUs`;
  }
  return 'cost unknown';
}

/** One sentence naming stale sources, or nothing when all are current. */
export function staleSentence(fresh: Freshness): string {
  if (!fresh.stale) return '';
  const names = fresh.staleSources
    .map((s) => `${s.label} (${s.checked})`)
    .join(', ');
  return (
    `Some prices were last checked more than ${String(fresh.maxAgeDays)} ` +
    `days ago: ${names}. Check them before quoting these figures.`
  );
}

function summarize(
  inputs: PlanInputs,
  assumptions: Assumptions,
  base: Scenario,
  recommendation: Recommendation,
  fresh: Freshness,
): string {
  const work = assumptions.workTypes[inputs.workType].label;
  const who =
    `${formatCount(inputs.employees)} employees, ` +
    `${formatPercent(inputs.shareUsingAi)} using AI, ` +
    `${formatCount(inputs.promptsPerPersonPerDay)} prompts a day each ` +
    `(${work}): about ${formatCount(base.volume.promptsPerMonth)} prompts ` +
    'a month.';
  const model = recommendation.fits
    ? `Smallest workable model: ` +
      `${assumptions.modelSizes[recommendation.size].label}, ` +
      `${costPhrase(base.sizes.find((s) => s.size === recommendation.size))}, ` +
      `peak ${formatRate(base.peakLoad.requestsPerSecond)} requests a second.`
    : `No model size fits: ${recommendation.reason}`;
  const stale = staleSentence(fresh);
  return (
    `${who} ${model} Estimate using data as of ${assumptions.asOf}.` +
    (stale ? ` ${stale}` : '')
  );
}

/**
 * Runs the whole calculation for one set of checked inputs. `now` decides
 * which price sources count as stale.
 */
export function createPlan(
  inputs: PlanInputs,
  assumptions: Assumptions,
  now: Date = new Date(),
): Plan {
  const base = scenario(inputs, assumptions, 1);
  const recommendation = recommend(inputs, assumptions);
  const fresh = freshness(assumptions, now);
  return {
    isEstimate: true,
    data: {
      asOf: assumptions.asOf,
      version: assumptions.version,
      status: assumptions.status,
      freshness: fresh,
    },
    inputs,
    volume: base.volume,
    peakLoad: base.peakLoad,
    recommendation,
    sizes: base.sizes,
    scenarios: inputs.growthMultipliers.map((m) =>
      scenario(inputs, assumptions, m),
    ),
    growth: growthCurve(inputs, assumptions),
    summary: summarize(inputs, assumptions, base, recommendation, fresh),
  };
}
