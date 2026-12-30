/**
 * Updates price figures from vendors' own published price lists, with no AI
 * and no API keys. Pure: the caller fetches the pages and writes the file.
 * A page that fails to load or no longer has the expected row changes
 * nothing, so its source keeps its old checked date and shows as stale.
 */
import {
  MODEL_SIZES,
  type Assumptions,
  type ModelSize,
  type PriceSource,
} from '../core/types';

export interface ApiPrice {
  readonly input: number;
  readonly output: number;
}

export interface Change {
  readonly path: string;
  readonly from: number;
  readonly to: number;
}

export interface SourceReport {
  readonly id: string;
  readonly label: string;
  readonly outcome: 'updated' | 'failed' | 'manual';
  readonly message: string;
  readonly changes: readonly Change[];
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/** "[Claude X](link) (note)<sup>1</sup>" -> "Claude X (note)". */
function plainName(cell: string): string {
  return cell
    .replace(/<sup>.*?<\/sup>/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "$0.10 / MTok<sup>2</sup>" -> 0.1; anything else -> NaN. */
function dollars(cell: string): number {
  const match = /^\$([\d.]+)\s*\/\s*MTok/.exec(cell);
  return match?.[1] ? Number(match[1]) : Number.NaN;
}

/**
 * Reads Anthropic's pricing page (its Markdown version): the table whose
 * header has "Base input tokens" and "Output tokens". Returns each row's
 * base input and output price per million tokens, keyed by model name.
 */
export function parseAnthropicPricing(markdown: string): Map<string, ApiPrice> {
  const prices = new Map<string, ApiPrice>();
  const lines = markdown.split('\n');
  const header = lines.findIndex(
    (line) =>
      line.includes('Base input tokens') && line.includes('Output tokens'),
  );
  if (header < 0) return prices;
  const names = cells(lines[header] ?? '');
  const inputAt = names.indexOf('Base input tokens');
  const outputAt = names.indexOf('Output tokens');
  for (const line of lines.slice(header + 2)) {
    if (!line.trim().startsWith('|')) break;
    const row = cells(line);
    const input = dollars(row[inputAt] ?? '');
    const output = dollars(row[outputAt] ?? '');
    if (Number.isFinite(input) && Number.isFinite(output)) {
      prices.set(plainName(row[0] ?? ''), {input, output});
    }
  }
  return prices;
}

function failed(source: PriceSource, message: string): SourceReport {
  return {
    id: source.id,
    label: source.label,
    outcome: 'failed',
    message,
    changes: [],
  };
}

function nextVersion(version: string, today: string): string {
  const [day, count] = version.split('.');
  return day === today
    ? `${today}.${String(Number(count ?? 0) + 1)}`
    : `${today}.1`;
}

type Fetched = Readonly<Record<string, string | Error | undefined>>;

/**
 * New assumptions with every fetchable source's figures refreshed from its
 * page, plus a report per source. `pages` maps source id to the page text,
 * or to the error from fetching it.
 */
export function refreshAssumptions(
  assumptions: Assumptions,
  pages: Fetched,
  today: string,
): {assumptions: Assumptions; report: SourceReport[]} {
  const sizes = structuredClone(assumptions.modelSizes) as Record<
    ModelSize,
    {inputUsdPerMillionTokens: number; outputUsdPerMillionTokens: number}
  >;
  const sources: PriceSource[] = [];
  const report: SourceReport[] = [];
  let dirty = false;
  for (const source of assumptions.sources) {
    sources.push(source);
    if (!source.fetch) {
      report.push({
        id: source.id,
        label: source.label,
        outcome: 'manual',
        message: `Check by hand at ${source.url}.`,
        changes: [],
      });
      continue;
    }
    const page = pages[source.id];
    if (typeof page !== 'string') {
      report.push(
        failed(
          source,
          `Could not load the page: ${page?.message ?? 'not fetched'}.`,
        ),
      );
      continue;
    }
    const prices = parseAnthropicPricing(page);
    const missing = MODEL_SIZES.filter(
      (size) => !prices.has(source.fetch?.rows[size] ?? ''),
    );
    if (missing.length > 0) {
      const rows = missing.map((size) => source.fetch?.rows[size]).join(', ');
      report.push(failed(source, `The page no longer lists: ${rows}.`));
      continue;
    }
    const changes: Change[] = [];
    for (const size of MODEL_SIZES) {
      const price = prices.get(source.fetch.rows[size]);
      if (!price) continue; // Checked above; kept for the type checker.
      const target = sizes[size];
      for (const [key, value] of [
        ['inputUsdPerMillionTokens', price.input],
        ['outputUsdPerMillionTokens', price.output],
      ] as const) {
        if (target[key] !== value) {
          changes.push({
            path: `modelSizes.${size}.${key}`,
            from: target[key],
            to: value,
          });
          target[key] = value;
        }
      }
    }
    if (changes.length > 0 || source.checked !== today) dirty = true;
    sources[sources.length - 1] = {...source, checked: today};
    report.push({
      id: source.id,
      label: source.label,
      outcome: 'updated',
      message:
        changes.length > 0
          ? `${String(changes.length)} figures changed.`
          : 'No price changed.',
      changes,
    });
  }
  if (!dirty) {
    return {assumptions, report};
  }
  return {
    assumptions: {
      ...assumptions,
      version: nextVersion(assumptions.version, today),
      asOf: today,
      sources,
      modelSizes: sizes as unknown as Assumptions['modelSizes'],
    },
    report,
  };
}
