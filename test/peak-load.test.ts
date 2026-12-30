import {describe, expect, it} from 'vitest';
import {peakLoad} from '../src/core/peak-load';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('peakLoad', () => {
  // Hand check: 500 x 0.4 x 10 x 0.2 / 3600 = 0.1111 requests a second.
  it('matches the hand-checked example for quick chat', () => {
    const load = peakLoad(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS);
    expect(load.requestsPerSecond).toBeCloseTo(0.111111, 6);
    expect(load.outputTokensPerSecond).toBeCloseTo(33.3333, 4);
    expect(load.burstOutputTokensPerSecond).toBeCloseTo(66.6667, 4);
  });

  it('uses the output size of the work type', () => {
    const load = peakLoad(
      {...DOC_DEFAULT_INPUTS, workType: 'coding'},
      TEST_ASSUMPTIONS,
    );
    expect(load.outputTokensPerSecond).toBeCloseTo(111.1111, 4);
  });

  it('scales with the usage multiplier', () => {
    const load = peakLoad(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, 3);
    expect(load.requestsPerSecond).toBeCloseTo(0.333333, 6);
  });

  it('leaves the burst out of the reported peak and in the sizing load', () => {
    const load = peakLoad(
      {...DOC_DEFAULT_INPUTS, burstFactor: 1},
      TEST_ASSUMPTIONS,
    );
    expect(load.burstOutputTokensPerSecond).toBe(load.outputTokensPerSecond);
  });
});
