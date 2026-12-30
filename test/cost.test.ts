import {describe, expect, it} from 'vitest';
import {
  cloudMonthlyUsd,
  gpusNeeded,
  gpusPerReplica,
  replicaOutputTokensPerSecond,
  selfHostedMonthlyUsd,
} from '../src/core/cost';
import {TEST_ASSUMPTIONS} from './fixtures/assumptions';

const QUICK_CHAT_VOLUME = {
  promptsPerMonth: 42_000,
  tokensInPerMonth: 21_000_000,
  tokensOutPerMonth: 12_600_000,
};

describe('cloudMonthlyUsd', () => {
  // Hand check: 21 x $0.15 + 12.6 x $0.60 = $10.71.
  it.each([
    ['small', 10.71],
    ['medium', 252],
    ['large', 1260],
  ] as const)('prices quick chat on a %s model', (size, usd) => {
    expect(
      cloudMonthlyUsd(QUICK_CHAT_VOLUME, TEST_ASSUMPTIONS.modelSizes[size]),
    ).toBeCloseTo(usd, 6);
  });
});

describe('gpusNeeded', () => {
  const large = TEST_ASSUMPTIONS.modelSizes.large;

  it('rounds up and adds the spare', () => {
    // 66.7 / 300 rounds up to 1, plus 1 spare.
    expect(gpusNeeded(66.67, large, TEST_ASSUMPTIONS)).toBe(2);
  });

  it('adds exactly one GPU when the load sits on a boundary', () => {
    expect(gpusNeeded(600, large, TEST_ASSUMPTIONS)).toBe(3);
  });

  it('needs no GPUs when there is no load', () => {
    expect(gpusNeeded(0, large, TEST_ASSUMPTIONS)).toBe(0);
  });
});

describe('big models that need several GPUs per copy', () => {
  // 300 GB on 80 GB GPUs: 3.75 rounds up to 4 GPUs per copy.
  const big = {...TEST_ASSUMPTIONS.modelSizes.large, modelMemoryGb: 300};

  it('rounds memory needed / one GPU up to whole GPUs', () => {
    expect(
      gpusPerReplica(TEST_ASSUMPTIONS.modelSizes.large, TEST_ASSUMPTIONS),
    ).toBe(1);
    expect(gpusPerReplica(big, TEST_ASSUMPTIONS)).toBe(4);
  });

  it('scales throughput by the GPU count less the overhead', () => {
    // 4 GPUs x 300 tokens/s x (1 - 0.1) = 1080.
    expect(replicaOutputTokensPerSecond(big, TEST_ASSUMPTIONS)).toBeCloseTo(
      1080,
      6,
    );
    // One GPU loses nothing to GPUs talking to each other.
    expect(
      replicaOutputTokensPerSecond(
        TEST_ASSUMPTIONS.modelSizes.large,
        TEST_ASSUMPTIONS,
      ),
    ).toBe(300);
  });

  it('buys whole copies, and the spare is a whole copy too', () => {
    // 1 copy for the load + 1 spare copy, 4 GPUs each.
    expect(gpusNeeded(66.67, big, TEST_ASSUMPTIONS)).toBe(8);
    expect(gpusNeeded(1080, big, TEST_ASSUMPTIONS)).toBe(8);
    expect(gpusNeeded(1081, big, TEST_ASSUMPTIONS)).toBe(12);
    expect(gpusNeeded(0, big, TEST_ASSUMPTIONS)).toBe(0);
  });
});

describe('selfHostedMonthlyUsd', () => {
  it('runs every GPU around the clock', () => {
    // 2 GPUs x $2.50 x 730 hours.
    expect(
      selfHostedMonthlyUsd(
        2,
        TEST_ASSUMPTIONS.modelSizes.small,
        TEST_ASSUMPTIONS,
      ),
    ).toBe(3650);
  });
});
