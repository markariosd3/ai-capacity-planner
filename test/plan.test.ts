import {describe, expect, it} from 'vitest';
import {createPlan} from '../src/core/plan';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('createPlan', () => {
  const today = new Date('2026-12-29T12:00:00Z');
  const plan = createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, today);

  it('labels itself an estimate and dates its data', () => {
    expect(plan.isEstimate).toBe(true);
    expect(plan.data).toMatchObject({
      asOf: '2026-12-16',
      version: 'test-1',
      status: 'placeholder',
      freshness: {today: '2026-12-29', stale: false, maxAgeDays: 30},
    });
  });

  it('says when its prices are stale', () => {
    const later = createPlan(
      DOC_DEFAULT_INPUTS,
      TEST_ASSUMPTIONS,
      new Date('2027-02-01T12:00:00Z'),
    );
    expect(later.data.freshness.stale).toBe(true);
    expect(later.summary).toContain('Some prices were last checked');
  });

  it('says how many GPUs each copy of a big model needs', () => {
    const big = createPlan(DOC_DEFAULT_INPUTS, {
      ...TEST_ASSUMPTIONS,
      modelSizes: {
        ...TEST_ASSUMPTIONS.modelSizes,
        large: {...TEST_ASSUMPTIONS.modelSizes.large, modelMemoryGb: 300},
      },
    });
    const large = big.sizes.find((s) => s.size === 'large');
    expect(large?.selfHosted).toMatchObject({gpus: 8, gpusPerReplica: 4});
  });

  it('echoes the inputs it used', () => {
    expect(plan.inputs).toEqual(DOC_DEFAULT_INPUTS);
  });

  it('reports volume, peak load and the recommended size', () => {
    expect(plan.volume.promptsPerMonth).toBe(42_000);
    expect(plan.peakLoad.requestsPerSecond).toBeCloseTo(0.1111, 4);
    expect(plan.recommendation).toEqual({
      fits: true,
      size: 'small',
      decidedBy: 'smallest-size',
      reason: expect.stringContaining('Quick chat') as unknown,
    });
  });

  it('costs every size both ways', () => {
    const small = plan.sizes.find((s) => s.size === 'small');
    expect(small?.cloudMonthlyUsd).toBeCloseTo(10.71, 6);
    expect(small?.selfHosted).toEqual({
      gpus: 2,
      gpusPerReplica: 1,
      monthlyUsd: 3650,
    });
  });

  it('leaves out self-hosting when only the cloud was asked for', () => {
    const cloudOnly = createPlan(
      {...DOC_DEFAULT_INPUTS, hosting: 'cloud'},
      TEST_ASSUMPTIONS,
    );
    expect(cloudOnly.sizes.every((s) => s.selfHosted === null)).toBe(true);
    expect(cloudOnly.sizes.every((s) => s.cloudMonthlyUsd !== null)).toBe(true);
  });

  it('leaves out the cloud when only self-hosting was asked for', () => {
    const selfOnly = createPlan(
      {...DOC_DEFAULT_INPUTS, hosting: 'self-hosted'},
      TEST_ASSUMPTIONS,
    );
    expect(selfOnly.sizes.every((s) => s.cloudMonthlyUsd === null)).toBe(true);
  });

  it('adds one scenario per growth multiplier', () => {
    expect(plan.scenarios.map((s) => s.multiplier)).toEqual([1, 2, 5]);
    expect(plan.scenarios[2]?.volume.promptsPerMonth).toBe(210_000);
  });

  it('includes the growth curve and a one-line summary', () => {
    expect(plan.growth.points).toHaveLength(19);
    expect(plan.summary).toBe(
      '500 employees, 40% using AI, 10 prompts a day each (Quick chat): ' +
        'about 42,000 prompts a month. Smallest workable model: Small, ' +
        '$11 a month on a cloud API, peak 0.11 requests a second. ' +
        'Estimate using data as of 2026-12-16.',
    );
  });

  it('summarizes plainly when no model size fits', () => {
    const noFit = createPlan(
      {
        ...DOC_DEFAULT_INPUTS,
        tokenProfile: {tokensInPerPrompt: 150_000, tokensOutPerPrompt: 1000},
      },
      TEST_ASSUMPTIONS,
    );
    expect(noFit.recommendation.fits).toBe(false);
    expect(noFit.summary).toContain('No model size fits');
  });

  it('summarizes a self-hosted plan with its GPU cost', () => {
    const selfOnly = createPlan(
      {...DOC_DEFAULT_INPUTS, hosting: 'self-hosted'},
      TEST_ASSUMPTIONS,
    );
    expect(selfOnly.summary).toContain('$3,650 a month self-hosted on 2 GPUs');
  });
});
