import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {parseAssumptions} from '../src/core/assumptions';
import type {Assumptions} from '../src/core/types';
import {parseAnthropicPricing, refreshAssumptions} from '../src/refresh/prices';
import {TEST_ASSUMPTIONS} from './fixtures/assumptions';

const page = readFileSync(
  resolve(import.meta.dirname, 'fixtures/anthropic-pricing.md'),
  'utf8',
);

const WITH_FETCH: Assumptions = {
  ...TEST_ASSUMPTIONS,
  sources: [
    {
      id: 'api-prices',
      label: 'Claude API prices',
      url: 'https://example.com/pricing.md',
      checked: '2026-11-01',
      covers: [
        'modelSizes.small.inputUsdPerMillionTokens',
        'modelSizes.small.outputUsdPerMillionTokens',
      ],
      fetch: {
        kind: 'anthropic-pricing-md',
        rows: {
          small: 'Claude Haiku 5.5 (for prompts up to 100,000 tokens)',
          medium: 'Claude Sonnet 5.6',
          large: 'Claude Opus 5.6',
        },
      },
    },
    {
      id: 'gpu',
      label: 'GPU rental page',
      url: 'https://example.com/gpus',
      checked: '2026-11-01',
      covers: ['modelSizes.small.gpuUsdPerHour'],
    },
  ],
};

describe('parseAnthropicPricing', () => {
  it('reads base input and output prices from the model table only', () => {
    const prices = parseAnthropicPricing(page);
    expect(prices.get('Claude Opus 5.6')).toEqual({input: 4, output: 20});
    expect(
      prices.get('Claude Haiku 5.5 (for prompts up to 100,000 tokens)'),
    ).toEqual({input: 0.1, output: 0.5});
    expect(prices.size).toBe(3);
  });

  it('finds nothing in a page without the table', () => {
    expect(parseAnthropicPricing('# Moved').size).toBe(0);
  });
});

describe('refreshAssumptions', () => {
  it('updates fetched prices and their checked date, leaves the rest', () => {
    const {assumptions, report} = refreshAssumptions(
      WITH_FETCH,
      {'api-prices': page},
      '2026-12-29',
    );
    expect(assumptions.modelSizes.large.inputUsdPerMillionTokens).toBe(4);
    expect(assumptions.modelSizes.large.outputUsdPerMillionTokens).toBe(20);
    expect(assumptions.modelSizes.small.outputUsdPerMillionTokens).toBe(0.5);
    expect(assumptions.sources[0]?.checked).toBe('2026-12-29');
    expect(assumptions.sources[1]?.checked).toBe('2026-11-01');
    expect(assumptions.asOf).toBe('2026-12-29');
    expect(assumptions.version).toBe('2026-12-29.1');
    expect(report.map((r) => [r.id, r.outcome])).toEqual([
      ['api-prices', 'updated'],
      ['gpu', 'manual'],
    ]);
    expect(report[0]?.changes).toContainEqual({
      path: 'modelSizes.large.inputUsdPerMillionTokens',
      from: 15,
      to: 4,
    });
    expect(parseAssumptions(assumptions).ok).toBe(true);
  });

  it('never guesses: a failed fetch or a missing row changes nothing', () => {
    for (const fetched of [new Error('timed out'), '# Moved']) {
      const {assumptions, report} = refreshAssumptions(
        WITH_FETCH,
        {'api-prices': fetched},
        '2026-12-29',
      );
      expect(assumptions).toEqual(WITH_FETCH);
      expect(report[0]?.outcome).toBe('failed');
      expect(report[0]?.message).not.toBe('');
    }
  });

  it("leaves the file alone when nothing changed since today's check", () => {
    const once = refreshAssumptions(
      WITH_FETCH,
      {'api-prices': page},
      '2026-12-29',
    ).assumptions;
    const again = refreshAssumptions(once, {'api-prices': page}, '2026-12-29');
    expect(again.assumptions).toBe(once);
    expect(again.report[0]?.outcome).toBe('updated');
  });

  it('counts the version up when run twice in a day', () => {
    const once = refreshAssumptions(
      WITH_FETCH,
      {'api-prices': page},
      '2026-12-29',
    ).assumptions;
    const twice = refreshAssumptions(
      {...once, sources: WITH_FETCH.sources},
      {'api-prices': page},
      '2026-12-29',
    ).assumptions;
    expect(twice.version).toBe('2026-12-29.2');
  });
});

describe('refreshAssumptions edge cases', () => {
  it('reports a source that was never fetched', () => {
    const {report} = refreshAssumptions(WITH_FETCH, {}, '2026-12-29');
    expect(report[0]).toMatchObject({outcome: 'failed'});
    expect(report[0]?.message).toContain('not fetched');
  });

  it('skips rows whose prices are not dollar figures', () => {
    const odd = `| Model | Base input tokens | Output tokens |\n| - | - | - |\n| Claude Opus 5.6 | free | $20 / MTok |\n`;
    expect(parseAnthropicPricing(odd).size).toBe(0);
  });
});
