import Papa from 'papaparse';
import type {Result} from './result';
import type {PlanInputs} from './types';

/** One prompt from an AI gateway's usage export. */
export interface UsageRecord {
  readonly user: string;
  readonly timestamp: Date;
  readonly tokensIn: number;
  readonly tokensOut: number;
}

export interface UsageRowError {
  /** 1-based line in the file; the header is line 1. */
  readonly line: number;
  readonly message: string;
}

export interface ParsedUsage {
  readonly records: readonly UsageRecord[];
  readonly errors: readonly UsageRowError[];
}

/** Averages measured from a usage file. */
export interface UsageSummary {
  readonly prompts: number;
  readonly activeUsers: number;
  /** Distinct UTC dates with at least one prompt. */
  readonly days: number;
  /** Rounded to a whole token, at least 1. */
  readonly tokensInPerPrompt: number;
  readonly tokensOutPerPrompt: number;
  readonly promptsPerActiveUserPerDay: number;
  /** Mean over days of (prompts in the day's busiest UTC hour / day's prompts). */
  readonly busiestHourShare: number;
}

const REQUIRED_COLUMNS = ['user', 'timestamp', 'tokens_in', 'tokens_out'];
const WHOLE_NUMBER = /^\d+$/;

type ColumnIndex = Readonly<Record<string, number>>;

function indexColumns(header: readonly string[]): ColumnIndex {
  return Object.fromEntries(
    header.map((name, i) => [name.trim().toLowerCase(), i]),
  );
}

function isBlankRow(row: readonly string[]): boolean {
  return row.every((cell) => cell.trim() === '');
}

function parseRow(
  row: readonly string[],
  columns: ColumnIndex,
): Result<UsageRecord, string> {
  const cell = (name: string): string =>
    (row[columns[name] ?? -1] ?? '').trim();
  const user = cell('user');
  const timestamp = new Date(cell('timestamp'));
  const tokensIn = cell('tokens_in');
  const tokensOut = cell('tokens_out');
  if (user === '') {
    return {ok: false, error: 'user is empty.'};
  }
  if (Number.isNaN(timestamp.getTime())) {
    return {ok: false, error: 'timestamp is not a date and time.'};
  }
  if (!WHOLE_NUMBER.test(tokensIn) || !WHOLE_NUMBER.test(tokensOut)) {
    return {
      ok: false,
      error: 'tokens_in and tokens_out must be whole numbers.',
    };
  }
  return {
    ok: true,
    value: {
      user,
      timestamp,
      tokensIn: Number(tokensIn),
      tokensOut: Number(tokensOut),
    },
  };
}

/**
 * Reads a gateway export with columns user, timestamp, tokens_in, tokens_out
 * (any order or case). Bad rows are skipped and reported by line number.
 */
export function parseUsageCsv(text: string): ParsedUsage {
  const rows = Papa.parse<string[]>(text, {skipEmptyLines: false}).data;
  const header = rows[0] ?? [];
  const columns = indexColumns(header);
  const missing = REQUIRED_COLUMNS.filter((name) => !(name in columns));
  if (missing.length > 0) {
    return {
      records: [],
      errors: [{line: 1, message: `Missing column(s): ${missing.join(', ')}.`}],
    };
  }
  const records: UsageRecord[] = [];
  const errors: UsageRowError[] = [];
  rows.slice(1).forEach((row, i) => {
    if (isBlankRow(row)) {
      return;
    }
    const parsed = parseRow(row, columns);
    if (parsed.ok) {
      records.push(parsed.value);
    } else {
      errors.push({line: i + 2, message: parsed.error});
    }
  });
  return {records, errors};
}

function countBy<T>(
  items: readonly T[],
  key: (item: T) => string,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

function utcDate(record: UsageRecord): string {
  return record.timestamp.toISOString().slice(0, 10);
}

function averageBusiestHourShare(records: readonly UsageRecord[]): number {
  const promptsByDay = countBy(records, utcDate);
  const promptsByHour = countBy(records, (r) =>
    r.timestamp.toISOString().slice(0, 13),
  );
  const busiestByDay = new Map<string, number>();
  for (const [hour, count] of promptsByHour) {
    const day = hour.slice(0, 10);
    busiestByDay.set(day, Math.max(busiestByDay.get(day) ?? 0, count));
  }
  let total = 0;
  for (const [day, prompts] of promptsByDay) {
    total += (busiestByDay.get(day) ?? 0) / prompts;
  }
  return total / promptsByDay.size;
}

function averageTokens(total: number, prompts: number): number {
  return Math.max(1, Math.round(total / prompts));
}

/** Measures the averages the planner needs from parsed usage records. */
export function summarizeUsage(
  records: readonly UsageRecord[],
): Result<UsageSummary, string> {
  if (records.length === 0) {
    return {ok: false, error: 'The usage file has no valid rows.'};
  }
  const prompts = records.length;
  const activeUsers = new Set(records.map((r) => r.user)).size;
  const days = new Set(records.map(utcDate)).size;
  const sum = (pick: (r: UsageRecord) => number): number =>
    records.reduce((acc, r) => acc + pick(r), 0);
  return {
    ok: true,
    value: {
      prompts,
      activeUsers,
      days,
      tokensInPerPrompt: averageTokens(
        sum((r) => r.tokensIn),
        prompts,
      ),
      tokensOutPerPrompt: averageTokens(
        sum((r) => r.tokensOut),
        prompts,
      ),
      promptsPerActiveUserPerDay: prompts / activeUsers / days,
      busiestHourShare: averageBusiestHourShare(records),
    },
  };
}

/** Replaces the guessed inputs with measured ones; headcount stays as given. */
export function applyUsage(
  inputs: PlanInputs,
  usage: UsageSummary,
): PlanInputs {
  return {
    ...inputs,
    shareUsingAi: Math.min(1, usage.activeUsers / inputs.employees),
    promptsPerPersonPerDay: usage.promptsPerActiveUserPerDay,
    busiestHourShare: usage.busiestHourShare,
    tokenProfile: {
      tokensInPerPrompt: usage.tokensInPerPrompt,
      tokensOutPerPrompt: usage.tokensOutPerPrompt,
    },
  };
}
