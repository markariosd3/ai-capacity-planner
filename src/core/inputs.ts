import {
  HOSTING_OPTIONS,
  WORK_TYPES,
  type PlanInputs,
  type TokenProfile,
} from './types';

/** The defaults from the requirements doc. */
export const DEFAULT_INPUTS: PlanInputs = Object.freeze({
  employees: 500,
  shareUsingAi: 0.4,
  promptsPerPersonPerDay: 10,
  workType: 'quick-chat',
  workingDaysPerMonth: 21,
  busiestHourShare: 0.2,
  burstFactor: 2,
  hosting: 'both',
  growthMultipliers: Object.freeze([1, 2, 5]),
});

export const LIMITS = Object.freeze({
  maxEmployees: 10_000_000,
  maxPromptsPerPersonPerDay: 1000,
  maxBurstFactor: 20,
  maxGrowthMultiplier: 100,
  maxGrowthScenarios: 10,
  maxTokensPerPrompt: 2_000_000,
});

export interface FieldError {
  /** Dotted path to the field, or '' for the whole input. */
  readonly field: string;
  readonly message: string;
}

export type ResolvedInputs =
  | {readonly ok: true; readonly value: PlanInputs}
  | {readonly ok: false; readonly errors: readonly FieldError[]};

type Check = (value: unknown, field: string) => FieldError | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberIn(
  min: number,
  max: number,
  options: {integer?: boolean; minExclusive?: boolean} = {},
): Check {
  return (value, field) => {
    const isNumber = typeof value === 'number' && Number.isFinite(value);
    const tooLow =
      isNumber && (options.minExclusive ? value <= min : value < min);
    if (!isNumber || tooLow || value > max) {
      const low = options.minExclusive ? `more than ${min}` : `at least ${min}`;
      return {field, message: `Must be a number ${low} and at most ${max}.`};
    }
    if (options.integer && !Number.isInteger(value)) {
      return {field, message: 'Must be a whole number.'};
    }
    return null;
  };
}

function oneOf(options: readonly string[]): Check {
  return (value, field) =>
    typeof value === 'string' && options.includes(value)
      ? null
      : {field, message: `Must be one of: ${options.join(', ')}.`};
}

const checkMultipliers: Check = (value, field) => {
  const checkOne = numberIn(0, LIMITS.maxGrowthMultiplier, {
    minExclusive: true,
  });
  const valid =
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= LIMITS.maxGrowthScenarios &&
    value.every((m) => checkOne(m, field) === null);
  return valid
    ? null
    : {
        field,
        message:
          `Must be a list of 1 to ${LIMITS.maxGrowthScenarios} numbers, ` +
          `each more than 0 and at most ${LIMITS.maxGrowthMultiplier}.`,
      };
};

const FIELD_CHECKS: Readonly<Record<keyof PlanInputs, Check | null>> = {
  employees: numberIn(1, LIMITS.maxEmployees, {integer: true}),
  shareUsingAi: numberIn(0, 1),
  promptsPerPersonPerDay: numberIn(0, LIMITS.maxPromptsPerPersonPerDay),
  workType: oneOf(WORK_TYPES),
  workingDaysPerMonth: numberIn(1, 31),
  busiestHourShare: numberIn(0, 1, {minExclusive: true}),
  burstFactor: numberIn(1, LIMITS.maxBurstFactor),
  hosting: oneOf(HOSTING_OPTIONS),
  growthMultipliers: checkMultipliers,
  // Checked separately because it is an object.
  tokenProfile: null,
};

function checkTokenProfile(value: unknown): FieldError[] {
  if (!isRecord(value)) {
    return [{field: 'tokenProfile', message: 'Must be an object.'}];
  }
  const check = numberIn(1, LIMITS.maxTokensPerPrompt, {integer: true});
  const keys: (keyof TokenProfile)[] = [
    'tokensInPerPrompt',
    'tokensOutPerPrompt',
  ];
  return keys.flatMap((key) => {
    const error = check(value[key], `tokenProfile.${key}`);
    return error ? [error] : [];
  });
}

function checkFields(raw: Record<string, unknown>): FieldError[] {
  return Object.entries(raw).flatMap(([field, value]): FieldError[] => {
    if (!(field in FIELD_CHECKS)) {
      return [{field, message: 'Unknown field.'}];
    }
    if (field === 'tokenProfile') {
      return checkTokenProfile(value);
    }
    const error = FIELD_CHECKS[field as keyof PlanInputs]?.(value, field);
    return error ? [error] : [];
  });
}

/**
 * Checks untrusted input (from JSON, a URL or a form) and fills what is left
 * out with DEFAULT_INPUTS. Reports every problem, not just the first.
 */
export function resolveInputs(raw: unknown): ResolvedInputs {
  if (!isRecord(raw)) {
    return {
      ok: false,
      errors: [{field: '', message: 'Inputs must be a JSON object.'}],
    };
  }
  const errors = checkFields(raw);
  if (errors.length > 0) {
    return {ok: false, errors};
  }
  return {ok: true, value: {...DEFAULT_INPUTS, ...raw}};
}
