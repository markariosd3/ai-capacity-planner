import type {Hosting, PlanInputs, WorkType} from './types';

/**
 * Encodes inputs as a URL hash of letters, digits and hyphens only, such as
 * "e500-a40-p10-tq-d21-h20-b2-sb-g1x2x5", so a shared link survives hosts
 * that pass nothing but a plain #name. Each part is a letter and a value;
 * "o" stands for a decimal point ("p2o5" is 2.5 prompts a day).
 */

type MutableInputs = {-readonly [K in keyof PlanInputs]?: PlanInputs[K]};

const WORK_CODES: Readonly<Record<WorkType, string>> = {
  'quick-chat': 'q',
  'long-documents': 'l',
  coding: 'c',
};

const HOSTING_CODES: Readonly<Record<Hosting, string>> = {
  cloud: 'c',
  'self-hosted': 's',
  both: 'b',
};

const NUMBER = /^\d+(?:o\d+)?$/;

function encodeNumber(value: number): string {
  return String(Number(value.toFixed(4))).replace('.', 'o');
}

function decodeNumber(text: string): number | null {
  return NUMBER.test(text) ? Number(text.replace('o', '.')) : null;
}

function invert<K extends string>(
  codes: Readonly<Record<K, string>>,
): Map<string, K> {
  return new Map(
    (Object.entries(codes) as [K, string][]).map(([key, code]) => [code, key]),
  );
}

const WORK_BY_CODE = invert(WORK_CODES);
const HOSTING_BY_CODE = invert(HOSTING_CODES);

/** Turns inputs into the hash text, without the leading "#". */
export function encodeInputsToHash(inputs: PlanInputs): string {
  const parts = [
    `e${encodeNumber(inputs.employees)}`,
    `a${encodeNumber(inputs.shareUsingAi * 100)}`,
    `p${encodeNumber(inputs.promptsPerPersonPerDay)}`,
    `t${WORK_CODES[inputs.workType]}`,
    `d${encodeNumber(inputs.workingDaysPerMonth)}`,
    `h${encodeNumber(inputs.busiestHourShare * 100)}`,
    `b${encodeNumber(inputs.burstFactor)}`,
    `s${HOSTING_CODES[inputs.hosting]}`,
    `g${inputs.growthMultipliers.map(encodeNumber).join('x')}`,
  ];
  if (inputs.tokenProfile) {
    parts.push(
      `i${encodeNumber(inputs.tokenProfile.tokensInPerPrompt)}`,
      `u${encodeNumber(inputs.tokenProfile.tokensOutPerPrompt)}`,
    );
  }
  return parts.join('-');
}

/** Inputs read so far, with the two token sizes held apart until both are known. */
interface Draft extends MutableInputs {
  tokensIn?: number;
  tokensOut?: number;
}

type PartReader = (value: string, into: Draft) => boolean;

function numberInto(apply: (n: number, into: Draft) => void): PartReader {
  return (value, into) => {
    const n = decodeNumber(value);
    if (n === null) {
      return false;
    }
    apply(n, into);
    return true;
  };
}

const READERS: Readonly<Record<string, PartReader>> = {
  e: numberInto((n, into) => (into.employees = n)),
  a: numberInto((n, into) => (into.shareUsingAi = n / 100)),
  p: numberInto((n, into) => (into.promptsPerPersonPerDay = n)),
  d: numberInto((n, into) => (into.workingDaysPerMonth = n)),
  h: numberInto((n, into) => (into.busiestHourShare = n / 100)),
  b: numberInto((n, into) => (into.burstFactor = n)),
  i: numberInto((n, into) => (into.tokensIn = n)),
  u: numberInto((n, into) => (into.tokensOut = n)),
  t: (value, into) => {
    const workType = WORK_BY_CODE.get(value);
    if (workType) into.workType = workType;
    return workType !== undefined;
  },
  s: (value, into) => {
    const hosting = HOSTING_BY_CODE.get(value);
    if (hosting) into.hosting = hosting;
    return hosting !== undefined;
  },
  g: (value, into) => {
    const multipliers = value.split('x').map(decodeNumber);
    if (multipliers.some((m) => m === null)) return false;
    into.growthMultipliers = multipliers as number[];
    return true;
  },
};

const TOKEN_KEYS = new Set(['i', 'u']);

export interface DecodedHash {
  /** Only the inputs the hash set; check them with resolveInputs. */
  readonly inputs: Partial<PlanInputs>;
  /** Parts that could not be read. */
  readonly ignored: readonly string[];
}

/**
 * Reads inputs back from a hash, with or without its leading "#". Token sizes
 * count only in pairs, so a lone "i" or "u" part is ignored.
 */
export function decodeInputsFromHash(hash: string): DecodedHash {
  const draft: Draft = {};
  const ignored: string[] = [];
  const tokenParts: string[] = [];
  for (const part of hash.replace(/^#/, '').split('-').filter(Boolean)) {
    const key = part.charAt(0);
    if (!READERS[key]?.(part.slice(1), draft)) {
      ignored.push(part);
    } else if (TOKEN_KEYS.has(key)) {
      tokenParts.push(part);
    }
  }
  const {tokensIn, tokensOut, ...inputs} = draft;
  if (tokensIn !== undefined && tokensOut !== undefined) {
    inputs.tokenProfile = {
      tokensInPerPrompt: tokensIn,
      tokensOutPerPrompt: tokensOut,
    };
  } else {
    ignored.push(...tokenParts);
  }
  return {inputs, ignored};
}
