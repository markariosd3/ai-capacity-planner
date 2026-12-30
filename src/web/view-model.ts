import {parseAssumptions} from '../core/assumptions';
import {plainNumber} from '../core/format';
import type {Plan} from '../core/plan';
import type {Result} from '../core/result';
import {
  MODEL_SIZES,
  WORK_TYPES,
  type Assumptions,
  type ModelSize,
  type ModelSizeAssumptions,
  type PlanInputs,
  type WorkTypeAssumptions,
} from '../core/types';

/** Raw text from the form, keyed by input id. */
export type FormValues = Readonly<Partial<Record<keyof PlanInputs, string>>>;

const PERCENT_FIELDS = new Set(['shareUsingAi', 'busiestHourShare']);
const TEXT_FIELDS = new Set(['workType', 'hosting']);

function parseNumber(text: string): number {
  const cleaned = text.replaceAll(',', '').trim();
  return cleaned === '' ? Number.NaN : Number(cleaned);
}

/**
 * Converts form text to the raw shape resolveInputs checks. Percent fields
 * become fractions. Unreadable numbers become NaN so validation names them.
 */
export function formToRawInputs(values: FormValues): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const [field, text] of Object.entries(values)) {
    if (TEXT_FIELDS.has(field)) {
      raw[field] = text;
    } else if (field === 'growthMultipliers') {
      raw[field] = text.split(',').map(parseNumber);
    } else {
      const n = parseNumber(text);
      raw[field] = PERCENT_FIELDS.has(field) ? n / 100 : n;
    }
  }
  return raw;
}

/** Fills the form from inputs; the inverse of formToRawInputs. */
export function inputsToFormValues(
  inputs: PlanInputs,
): Record<Exclude<keyof PlanInputs, 'tokenProfile'>, string> {
  return {
    employees: String(inputs.employees),
    shareUsingAi: plainNumber(inputs.shareUsingAi * 100, 2),
    promptsPerPersonPerDay: plainNumber(inputs.promptsPerPersonPerDay, 2),
    workType: inputs.workType,
    workingDaysPerMonth: String(inputs.workingDaysPerMonth),
    busiestHourShare: plainNumber(inputs.busiestHourShare * 100, 2),
    burstFactor: String(inputs.burstFactor),
    hosting: inputs.hosting,
    growthMultipliers: inputs.growthMultipliers.join(', '),
  };
}

export interface ChartPoint {
  readonly multiplier: number;
  readonly cloudUsd: number;
  readonly selfHostedUsd: number;
  readonly gpus: number;
}

export interface ChartPanel {
  readonly size: ModelSize;
  readonly label: string;
  readonly points: readonly ChartPoint[];
  readonly selfHostingCheaperFrom: number | null;
  readonly outgrowsServerAt: number | null;
}

/** One small-multiple panel per model size, cloud against self-hosted. */
export function chartPanels(plan: Plan): ChartPanel[] {
  return MODEL_SIZES.map((size) => ({
    size,
    label: plan.sizes.find((s) => s.size === size)?.label ?? size,
    points: plan.growth.points.flatMap((point) => {
      const cost = point.sizes.find((s) => s.size === size);
      return cost
        ? [
            {
              multiplier: point.multiplier,
              cloudUsd: cost.cloudMonthlyUsd,
              selfHostedUsd: cost.selfHostedMonthlyUsd,
              gpus: cost.selfHostedGpus,
            },
          ]
        : [];
    }),
    selfHostingCheaperFrom: plan.growth.selfHostingCheaperFrom[size],
    outgrowsServerAt: plan.growth.outgrowsServerAt[size],
  }));
}

/** Plain sentences for the points where the picture changes as usage grows. */
export function jumpPointNotes(plan: Plan, gpusPerServer: number): string[] {
  const notes = chartPanels(plan).flatMap((panel) => {
    const found: string[] = [];
    if (panel.selfHostingCheaperFrom !== null) {
      found.push(
        `${panel.label}: self-hosting is cheaper from ` +
          `${plainNumber(panel.selfHostingCheaperFrom, 1)}x usage.`,
      );
    }
    if (panel.outgrowsServerAt !== null) {
      found.push(
        `${panel.label}: outgrows one ${gpusPerServer}-GPU server at ` +
          `${plainNumber(panel.outgrowsServerAt, 1)}x usage.`,
      );
    }
    return found;
  });
  return notes.length > 0
    ? notes
    : [
        'No size changes between cloud and self-hosting, or outgrows one ' +
          'server, up to 10x usage.',
      ];
}

export interface AssumptionField {
  /** Dotted path into Assumptions, also used as the input's name. */
  readonly path: string;
  readonly group: string;
  readonly label: string;
  readonly value: number;
}

const GENERAL_LABELS: readonly (readonly [keyof Assumptions, string])[] = [
  ['hoursPerMonth', 'Hours a month GPUs run'],
  ['contextFillLimit', 'Largest share of a context window used (0 to 1)'],
  ['gpusPerServer', 'GPUs per server'],
  ['spareGpus', 'Spare GPUs'],
  ['gpuMemoryGb', 'Memory of one GPU, GB'],
  ['multiGpuOverhead', 'Throughput lost when a copy spans GPUs (0 to 1)'],
  ['maxAgeDays', 'Days before a price counts as out of date'],
];

const WORK_TYPE_LABELS: readonly (readonly [
  keyof WorkTypeAssumptions,
  string,
])[] = [
  ['tokensInPerPrompt', 'Tokens in per prompt'],
  ['tokensOutPerPrompt', 'Tokens out per prompt'],
];

const MODEL_SIZE_LABELS: readonly (readonly [
  keyof ModelSizeAssumptions,
  string,
])[] = [
  ['inputUsdPerMillionTokens', '$ per million tokens in'],
  ['outputUsdPerMillionTokens', '$ per million tokens out'],
  ['contextWindowTokens', 'Context window, tokens'],
  ['outputTokensPerSecondPerGpu', 'Output tokens per second per GPU'],
  ['gpuUsdPerHour', 'GPU cost, $ per hour'],
  ['modelMemoryGb', 'GPU memory one model copy needs, GB'],
];

/** Every number in the calculation section, for the Advanced panel. */
export function assumptionFields(assumptions: Assumptions): AssumptionField[] {
  const general = GENERAL_LABELS.map(([key, label]) => ({
    path: key,
    group: 'General',
    label,
    value: assumptions[key] as number,
  }));
  const work = WORK_TYPES.flatMap((type) =>
    WORK_TYPE_LABELS.map(([key, label]) => ({
      path: `workTypes.${type}.${key}`,
      group: assumptions.workTypes[type].label,
      label,
      value: assumptions.workTypes[type][key] as number,
    })),
  );
  const sizes = MODEL_SIZES.flatMap((size) =>
    MODEL_SIZE_LABELS.map(([key, label]) => ({
      path: `modelSizes.${size}.${key}`,
      group: `${assumptions.modelSizes[size].label} model`,
      label,
      value: assumptions.modelSizes[size][key] as number,
    })),
  );
  return [...general, ...work, ...sizes];
}

function setPath(
  target: Record<string, unknown>,
  path: string,
  value: number,
): void {
  const keys = path.split('.');
  const last = keys.pop() ?? '';
  let node = target;
  for (const key of keys) {
    node = node[key] as Record<string, unknown>;
  }
  node[last] = value;
}

/** Applies Advanced-panel edits to a copy of the assumptions and checks them. */
export function applyAssumptionEdits(
  base: Assumptions,
  edits: Readonly<Record<string, string>>,
): Result<Assumptions, string[]> {
  const known = new Set(assumptionFields(base).map((f) => f.path));
  const unknown = Object.keys(edits).filter((path) => !known.has(path));
  if (unknown.length > 0) {
    return {ok: false, error: unknown.map((p) => `Unknown assumption: ${p}.`)};
  }
  const copy = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [path, text] of Object.entries(edits)) {
    setPath(copy, path, parseNumber(text));
  }
  return parseAssumptions(copy);
}
