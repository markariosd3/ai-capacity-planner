import {describe, expect, it} from 'vitest';
import {monthlyVolume, tokenProfileFor} from '../src/core/volume';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('tokenProfileFor', () => {
  it('uses the work type defaults when nothing was measured', () => {
    expect(tokenProfileFor(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS)).toEqual({
      tokensInPerPrompt: 500,
      tokensOutPerPrompt: 300,
    });
  });

  it('prefers a measured token profile', () => {
    const measured = {tokensInPerPrompt: 1234, tokensOutPerPrompt: 99};
    const inputs = {...DOC_DEFAULT_INPUTS, tokenProfile: measured};
    expect(tokenProfileFor(inputs, TEST_ASSUMPTIONS)).toEqual(measured);
  });
});

describe('monthlyVolume', () => {
  // Hand check: 500 x 0.4 x 10 x 21 = 42,000 prompts a month.
  it.each([
    ['quick-chat', 21_000_000, 12_600_000],
    ['long-documents', 336_000_000, 33_600_000],
    ['coding', 126_000_000, 42_000_000],
  ] as const)(
    'matches the hand-checked example for %s',
    (workType, tin, tout) => {
      const volume = monthlyVolume(
        {...DOC_DEFAULT_INPUTS, workType},
        TEST_ASSUMPTIONS,
      );
      expect(volume).toEqual({
        promptsPerMonth: 42_000,
        tokensInPerMonth: tin,
        tokensOutPerMonth: tout,
      });
    },
  );

  it('scales linearly with the usage multiplier', () => {
    const volume = monthlyVolume(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, 2.5);
    expect(volume.promptsPerMonth).toBe(105_000);
  });

  it('is zero when nobody uses AI', () => {
    const volume = monthlyVolume(
      {...DOC_DEFAULT_INPUTS, shareUsingAi: 0},
      TEST_ASSUMPTIONS,
    );
    expect(volume).toEqual({
      promptsPerMonth: 0,
      tokensInPerMonth: 0,
      tokensOutPerMonth: 0,
    });
  });
});
