import {plainNumber} from './format';
import type {Plan} from './plan';

const HEADER: readonly string[] = [
  'usage_multiplier',
  'model_size',
  'prompts_per_month',
  'tokens_in_per_month',
  'tokens_out_per_month',
  'peak_requests_per_second',
  'peak_output_tokens_per_second',
  'cloud_usd_per_month',
  'self_hosted_gpus',
  'self_hosted_usd_per_month',
  'data_as_of',
];

const NEEDS_QUOTES = /[",\r\n]/;

/** Quotes a cell when it holds a comma, quote or line break (RFC 4180). */
export function csvCell(value: string): string {
  if (!NEEDS_QUOTES.test(value)) {
    return value;
  }
  return `"${value.split('"').join('""')}"`;
}

function optional(value: number | null | undefined, places: number): string {
  return value == null ? '' : plainNumber(value, places);
}

/** One row per growth scenario and model size, ready for a spreadsheet. */
export function planToCsv(plan: Plan): string {
  const rows = plan.scenarios.flatMap((s) =>
    s.sizes.map((size) => [
      plainNumber(s.multiplier, 2),
      size.size,
      plainNumber(s.volume.promptsPerMonth, 0),
      plainNumber(s.volume.tokensInPerMonth, 0),
      plainNumber(s.volume.tokensOutPerMonth, 0),
      plainNumber(s.peakLoad.requestsPerSecond, 4),
      plainNumber(s.peakLoad.outputTokensPerSecond, 2),
      optional(size.cloudMonthlyUsd, 2),
      optional(size.selfHosted?.gpus, 0),
      optional(size.selfHosted?.monthlyUsd, 2),
      plan.data.asOf,
    ]),
  );
  const lines = [HEADER, ...rows].map((row) => row.map(csvCell).join(','));
  return `${lines.join('\n')}\n`;
}
