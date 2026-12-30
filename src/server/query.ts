import type {FieldError} from '../core/inputs';
import type {Result} from '../core/result';

const NUMERIC_FIELDS = new Set([
  'employees',
  'shareUsingAi',
  'promptsPerPersonPerDay',
  'workingDaysPerMonth',
  'busiestHourShare',
  'burstFactor',
]);
const TOKEN_FIELDS = ['tokensInPerPrompt', 'tokensOutPerPrompt'] as const;
const NUMBER = /^-?\d+(\.\d+)?$/;

function toNumber(field: string, text: string): Result<number, FieldError> {
  return NUMBER.test(text)
    ? {ok: true, value: Number(text)}
    : {ok: false, error: {field, message: 'Must be a number.'}};
}

function toNumberList(
  field: string,
  text: string,
): Result<number[], FieldError> {
  const parts = text.split(',');
  return parts.every((p) => NUMBER.test(p.trim()))
    ? {ok: true, value: parts.map(Number)}
    : {
        ok: false,
        error: {field, message: 'Must be numbers separated by commas.'},
      };
}

function convert(field: string, text: string): Result<unknown, FieldError> {
  if (NUMERIC_FIELDS.has(field)) return toNumber(field, text);
  if (field === 'growthMultipliers') return toNumberList(field, text);
  return {ok: true, value: text};
}

function readTokenProfile(
  params: URLSearchParams,
): Result<Record<string, unknown>, FieldError[]> {
  const present = TOKEN_FIELDS.filter((f) => params.has(f));
  if (present.length === 0) return {ok: true, value: {}};
  if (present.length === 1) {
    return {
      ok: false,
      error: [
        {
          field: 'tokenProfile',
          message: 'Give both tokensInPerPrompt and tokensOutPerPrompt.',
        },
      ],
    };
  }
  const errors: FieldError[] = [];
  const profile: Record<string, number> = {};
  for (const field of TOKEN_FIELDS) {
    const result = toNumber(`tokenProfile.${field}`, params.get(field) ?? '');
    if (result.ok) profile[field] = result.value;
    else errors.push(result.error);
  }
  return errors.length > 0
    ? {ok: false, error: errors}
    : {ok: true, value: {tokenProfile: profile}};
}

/**
 * Turns a query string into the same shape as a POST /v1/plan body, so both
 * go through one validator. Values are converted by field; repeats are refused.
 */
export function queryToInputs(
  params: URLSearchParams,
): Result<Record<string, unknown>, FieldError[]> {
  const errors: FieldError[] = [];
  const raw: Record<string, unknown> = {};
  for (const field of new Set(params.keys())) {
    if ((TOKEN_FIELDS as readonly string[]).includes(field)) continue;
    const values = params.getAll(field);
    if (values.length > 1) {
      errors.push({field, message: 'Give this parameter once.'});
      continue;
    }
    const result = convert(field, values[0] ?? '');
    if (result.ok) raw[field] = result.value;
    else errors.push(result.error);
  }
  const tokens = readTokenProfile(params);
  if (tokens.ok) Object.assign(raw, tokens.value);
  else errors.push(...tokens.error);
  return errors.length > 0
    ? {ok: false, error: errors}
    : {ok: true, value: raw};
}
