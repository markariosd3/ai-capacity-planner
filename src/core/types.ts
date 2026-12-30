/** The kinds of work the planner knows how to size. */
export const WORK_TYPES = ['quick-chat', 'long-documents', 'coding'] as const;
export type WorkType = (typeof WORK_TYPES)[number];

/** Model sizes, ordered from smallest to largest. */
export const MODEL_SIZES = ['small', 'medium', 'large'] as const;
export type ModelSize = (typeof MODEL_SIZES)[number];

export const HOSTING_OPTIONS = ['cloud', 'self-hosted', 'both'] as const;
export type Hosting = (typeof HOSTING_OPTIONS)[number];

/** Tokens sent to and returned by the model for one prompt. */
export interface TokenProfile {
  readonly tokensInPerPrompt: number;
  readonly tokensOutPerPrompt: number;
}

export interface WorkTypeAssumptions extends TokenProfile {
  readonly label: string;
  readonly minimumSize: ModelSize;
}

export interface ModelSizeAssumptions {
  readonly label: string;
  readonly inputUsdPerMillionTokens: number;
  readonly outputUsdPerMillionTokens: number;
  readonly contextWindowTokens: number;
  readonly outputTokensPerSecondPerGpu: number;
  readonly gpuUsdPerHour: number;
  /** GPU memory one copy of the model needs: weights plus working room. */
  readonly modelMemoryGb: number;
}

/** Fetches a source's figures without a person: see src/refresh. */
export interface AnthropicPricingFetch {
  readonly kind: 'anthropic-pricing-md';
  /** The price table row for each size, as the vendor's page names it. */
  readonly rows: Readonly<Record<ModelSize, string>>;
}

/** Where a set of figures came from and the day someone last checked them. */
export interface PriceSource {
  readonly id: string;
  readonly label: string;
  readonly url: string;
  /** YYYY-MM-DD. */
  readonly checked: string;
  /** Dotted paths of the figures this source backs, like modelSizes.small.gpuUsdPerHour. */
  readonly covers: readonly string[];
  readonly note?: string;
  /** Present when the refresh script can update this source on its own. */
  readonly fetch?: AnthropicPricingFetch;
}

export const DATA_STATUSES = [
  'placeholder',
  'partly-sourced',
  'sourced',
] as const;
export type DataStatus = (typeof DATA_STATUSES)[number];

/** Every editable number behind the calculation, with the date it was set. */
export interface Assumptions {
  readonly version: string;
  readonly asOf: string;
  readonly status: DataStatus;
  readonly note: string;
  /** A source checked longer ago than this many days counts as stale. */
  readonly maxAgeDays: number;
  readonly sources: readonly PriceSource[];
  readonly hoursPerMonth: number;
  /** Largest share of a context window one prompt and answer may fill. */
  readonly contextFillLimit: number;
  readonly gpusPerServer: number;
  readonly spareGpus: number;
  /** Memory of one GPU, in GB. */
  readonly gpuMemoryGb: number;
  /** Share of throughput lost when one model copy spans several GPUs (0 to under 1). */
  readonly multiGpuOverhead: number;
  readonly workTypes: Readonly<Record<WorkType, WorkTypeAssumptions>>;
  readonly modelSizes: Readonly<Record<ModelSize, ModelSizeAssumptions>>;
}

/** What a person tells the planner about their company. */
export interface PlanInputs {
  readonly employees: number;
  /** Fraction from 0 to 1. */
  readonly shareUsingAi: number;
  readonly promptsPerPersonPerDay: number;
  readonly workType: WorkType;
  readonly workingDaysPerMonth: number;
  /** Fraction from 0 to 1 of a day's prompts that land in its busiest hour. */
  readonly busiestHourShare: number;
  /** Multiplier of at least 1 for minute-level spikes above the hourly peak. */
  readonly burstFactor: number;
  readonly hosting: Hosting;
  /** Usage scenarios shown side by side, such as 1x, 2x and 5x. */
  readonly growthMultipliers: readonly number[];
  /** Measured token sizes that replace the work type's defaults. */
  readonly tokenProfile?: TokenProfile;
}
