import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {parseUsageCsv, summarizeUsage} from '../src/core/usage';

describe('public/sample-usage.csv', () => {
  const text = readFileSync(
    new URL('../public/sample-usage.csv', import.meta.url),
    'utf8',
  );

  it('parses with no row errors', () => {
    const parsed = parseUsageCsv(text);
    expect(parsed.errors).toEqual([]);
    expect(parsed.records.length).toBeGreaterThan(1000);
  });

  it('summarizes to believable quick-chat figures', () => {
    const summary = summarizeUsage(parseUsageCsv(text).records);
    expect(summary.ok).toBe(true);
    if (!summary.ok) return;
    expect(summary.value.days).toBe(10);
    expect(summary.value.activeUsers).toBe(60);
    expect(summary.value.tokensInPerPrompt).toBeGreaterThan(400);
    expect(summary.value.tokensInPerPrompt).toBeLessThan(800);
    expect(summary.value.busiestHourShare).toBeGreaterThan(0.1);
    expect(summary.value.busiestHourShare).toBeLessThan(0.4);
  });
});
