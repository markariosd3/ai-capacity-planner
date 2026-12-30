import rawData from '../../data/assumptions.json';
import {figurePaths, MODEL_SIZE_FIGURES} from './freshness';
import type {Result} from './result';
import {
  DATA_STATUSES,
  MODEL_SIZES,
  WORK_TYPES,
  type Assumptions,
  type ModelSizeAssumptions,
  type WorkTypeAssumptions,
} from './types';

type Raw = Record<string, unknown>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function checkPositive(
  raw: Raw,
  keys: readonly string[],
  path: string,
): string[] {
  return keys
    .filter((key) => !isPositive(raw[key]))
    .map((key) => `${path}${key} must be a positive number.`);
}

function checkTable(
  raw: Raw,
  table: string,
  entries: readonly string[],
  checkEntry: (entry: Raw, path: string) => string[],
): string[] {
  const value = raw[table];
  if (!isRecord(value)) {
    return [`${table} must be an object.`];
  }
  return entries.flatMap((name) => {
    const entry = value[name];
    return isRecord(entry)
      ? checkEntry(entry, `${table}.${name}.`)
      : [`${table}.${name} is missing.`];
  });
}

const WORK_TYPE_NUMBERS: readonly (keyof WorkTypeAssumptions)[] = [
  'tokensInPerPrompt',
  'tokensOutPerPrompt',
];

const MODEL_SIZE_NUMBERS: readonly (keyof ModelSizeAssumptions)[] =
  MODEL_SIZE_FIGURES;

function checkWorkType(entry: Raw, path: string): string[] {
  const errors = checkPositive(entry, WORK_TYPE_NUMBERS, path);
  if (!(MODEL_SIZES as readonly unknown[]).includes(entry.minimumSize)) {
    errors.push(`${path}minimumSize must be small, medium or large.`);
  }
  return errors;
}

function checkModelSize(entry: Raw, path: string): string[] {
  return checkPositive(entry, MODEL_SIZE_NUMBERS, path);
}

function checkTopLevel(raw: Raw): string[] {
  const errors: string[] = [];
  if (typeof raw.asOf !== 'string' || !DATE.test(raw.asOf)) {
    errors.push('asOf must be a date like 2026-12-16.');
  }
  if (!(DATA_STATUSES as readonly unknown[]).includes(raw.status)) {
    errors.push('status must be placeholder, partly-sourced or sourced.');
  }
  errors.push(
    ...checkPositive(
      raw,
      ['hoursPerMonth', 'gpusPerServer', 'gpuMemoryGb'],
      '',
    ),
  );
  const fill = raw.contextFillLimit;
  if (!isPositive(fill) || fill > 1) {
    errors.push('contextFillLimit must be more than 0 and at most 1.');
  }
  if (
    typeof raw.spareGpus !== 'number' ||
    !Number.isInteger(raw.spareGpus) ||
    raw.spareGpus < 0
  ) {
    errors.push('spareGpus must be a whole number of at least 0.');
  }
  const age = raw.maxAgeDays;
  if (typeof age !== 'number' || !Number.isInteger(age) || age < 1) {
    errors.push('maxAgeDays must be a whole number of at least 1.');
  }
  const overhead = raw.multiGpuOverhead;
  if (
    typeof overhead !== 'number' ||
    !Number.isFinite(overhead) ||
    overhead < 0 ||
    overhead >= 1
  ) {
    errors.push('multiGpuOverhead must be at least 0 and under 1.');
  }
  return errors;
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function checkSource(source: unknown, index: number): string[] {
  const path = `sources[${String(index)}]`;
  if (!isRecord(source)) return [`${path} must be an object.`];
  const errors = (['id', 'label'] as const)
    .filter((key) => !isText(source[key]))
    .map((key) => `${path}.${key} must be some text.`);
  if (typeof source.url !== 'string' || !source.url.startsWith('https://')) {
    errors.push(`${path}.url must start with https://.`);
  }
  if (typeof source.checked !== 'string' || !DATE.test(source.checked)) {
    errors.push(`${path}.checked must be a date like 2026-12-16.`);
  }
  const known = new Set(figurePaths());
  if (!Array.isArray(source.covers)) {
    errors.push(`${path}.covers must be a list of figure paths.`);
  } else {
    for (const covered of source.covers as unknown[]) {
      if (typeof covered !== 'string' || !known.has(covered)) {
        errors.push(
          `${path}.covers names ${String(covered)}, which is not a figure.`,
        );
      }
    }
  }
  return errors;
}

function checkSources(raw: Raw): string[] {
  if (!Array.isArray(raw.sources)) return ['sources must be a list.'];
  return (raw.sources as unknown[]).flatMap(checkSource);
}

/**
 * Checks a price and throughput file so a bad hand edit fails loudly instead
 * of producing quiet nonsense. Lists every problem found.
 */
export function parseAssumptions(raw: unknown): Result<Assumptions, string[]> {
  if (!isRecord(raw)) {
    return {ok: false, error: ['Assumptions must be a JSON object.']};
  }
  const errors = [
    ...checkTopLevel(raw),
    ...checkSources(raw),
    ...checkTable(raw, 'workTypes', WORK_TYPES, checkWorkType),
    ...checkTable(raw, 'modelSizes', MODEL_SIZES, checkModelSize),
  ];
  if (errors.length > 0) {
    return {ok: false, error: errors};
  }
  // Every field the calculation reads was checked above.
  return {ok: true, value: raw as unknown as Assumptions};
}

function loadShippedAssumptions(): Assumptions {
  const parsed = parseAssumptions(rawData);
  if (!parsed.ok) {
    throw new Error(
      `data/assumptions.json is invalid: ${parsed.error.join(' ')}`,
    );
  }
  return parsed.value;
}

/** The dated assumptions shipped in data/assumptions.json. */
export const DEFAULT_ASSUMPTIONS: Assumptions = loadShippedAssumptions();
