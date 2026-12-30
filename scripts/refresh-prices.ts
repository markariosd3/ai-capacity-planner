/**
 * npm run refresh-prices
 *
 * Fetches every price source in data/assumptions.json that has a `fetch`
 * entry, updates its figures and checked date, and writes the file back.
 * Needs no AI and no API keys. Sources without `fetch` are listed for a
 * person to check by hand; anything that fails keeps its old date so the
 * site and API show it as stale. Exits 1 only if the result would be invalid.
 */
import {appendFileSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseAssumptions} from '../src/core/assumptions';
import {freshness, isoDay} from '../src/core/freshness';
import {refreshAssumptions} from '../src/refresh/prices';

const file = resolve(import.meta.dirname, '../data/assumptions.json');
const parsed = parseAssumptions(JSON.parse(readFileSync(file, 'utf8')));
if (!parsed.ok) {
  console.error(`data/assumptions.json is invalid: ${parsed.error.join(' ')}`);
  process.exit(1);
}
const current = parsed.value;
const today = isoDay(new Date());

const pages: Record<string, string | Error> = {};
for (const source of current.sources) {
  if (!source.fetch) continue;
  try {
    const res = await fetch(source.url, {signal: AbortSignal.timeout(30_000)});
    pages[source.id] = res.ok
      ? await res.text()
      : new Error(`HTTP ${String(res.status)}`);
  } catch (error) {
    pages[source.id] =
      error instanceof Error ? error : new Error(String(error));
  }
}

const {assumptions, report} = refreshAssumptions(current, pages, today);
if (!parseAssumptions(assumptions).ok) {
  console.error(
    'The refreshed figures did not pass the checks; file left as it was.',
  );
  process.exit(1);
}
const changed = assumptions !== current;
if (changed) writeFileSync(file, `${JSON.stringify(assumptions, null, 2)}\n`);

const fresh = freshness(assumptions, new Date());
const lines = [
  `# Price refresh, ${today}`,
  '',
  ...report.map((r) => {
    const detail = r.changes
      .map((c) => `\n  - ${c.path}: ${String(c.from)} -> ${String(c.to)}`)
      .join('');
    return `- **${r.label}**: ${r.outcome}. ${r.message}${detail}`;
  }),
  '',
  fresh.stale
    ? `Stale (checked over ${String(fresh.maxAgeDays)} days ago): ${fresh.staleSources
        .map((s) => `${s.label} (${s.checked})`)
        .join(', ')}.`
    : 'No source is stale.',
];
const text = lines.join('\n');
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `changed=${String(changed)}\nstale=${String(fresh.stale)}\n`,
  );
}
writeFileSync(
  resolve(import.meta.dirname, '../price-refresh-report.md'),
  `${text}\n`,
);
