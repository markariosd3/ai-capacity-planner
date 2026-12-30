import {describe, expect, it} from 'vitest';
import {freshness} from '../src/core/freshness';
import {TEST_ASSUMPTIONS} from './fixtures/assumptions';

const on = (day: string): Date => new Date(`${day}T12:00:00Z`);

describe('freshness', () => {
  it('is fresh within the allowed age', () => {
    const result = freshness(TEST_ASSUMPTIONS, on('2026-12-29'));
    expect(result).toMatchObject({
      maxAgeDays: 30,
      today: '2026-12-29',
      oldestCheck: '2026-12-16',
      stale: false,
      staleSources: [],
    });
  });

  it('still counts a source checked exactly the allowed days ago as fresh', () => {
    expect(freshness(TEST_ASSUMPTIONS, on('2027-01-15')).stale).toBe(false);
  });

  it('flags each source checked too long ago', () => {
    const result = freshness(TEST_ASSUMPTIONS, on('2027-01-16'));
    expect(result.stale).toBe(true);
    expect(result.staleSources).toEqual([
      {
        id: 'test-prices',
        label: 'Test price list',
        checked: '2026-12-16',
        ageDays: 31,
      },
    ]);
  });

  it('lists the figures no source backs as estimates', () => {
    const result = freshness(TEST_ASSUMPTIONS, on('2026-12-29'));
    expect(result.estimatedFields).toContain(
      'modelSizes.large.outputTokensPerSecondPerGpu',
    );
    expect(result.estimatedFields).toContain('modelSizes.small.modelMemoryGb');
    expect(result.estimatedFields).not.toContain(
      'modelSizes.small.inputUsdPerMillionTokens',
    );
  });

  it('has no oldest check when nothing has a source', () => {
    const result = freshness(
      {...TEST_ASSUMPTIONS, sources: []},
      on('2026-12-29'),
    );
    expect(result.oldestCheck).toBeNull();
    expect(result.stale).toBe(false);
  });
});
