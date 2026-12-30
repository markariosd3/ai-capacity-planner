import {describe, expect, it} from 'vitest';
import {createPlan} from '../src/core/plan';
import {reportModel, verdictLine} from '../src/web/report';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

const today = new Date('2026-12-29T12:00:00Z');

describe('reportModel', () => {
  const plan = createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, today);
  const report = reportModel(plan, TEST_ASSUMPTIONS);

  it('leads with the key figures', () => {
    expect(report.figures.map((f) => f.label)).toEqual([
      'Recommended model',
      'Cloud API a month',
      'Self-hosted a month',
      'Peak requests a second',
    ]);
    expect(report.figures[1]?.value).toBe('$11');
    expect(report.figures[2]?.value).toBe('$3,650 (2 GPUs)');
  });

  it('describes the company in one line', () => {
    expect(report.scenario).toContain('500 employees');
    expect(report.scenario).toContain('40%');
  });

  it('lists every source with its checked date and whether it is stale', () => {
    expect(report.sources).toEqual([
      {
        label: 'Test price list',
        url: 'https://example.com/prices',
        checked: '2026-12-16',
        stale: false,
      },
    ]);
    const later = reportModel(
      createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, new Date('2027-03-01')),
      TEST_ASSUMPTIONS,
    );
    expect(later.sources[0]?.stale).toBe(true);
    expect(later.warning).toContain('Some prices were last checked');
  });

  it('carries the security points and both disclaimers', () => {
    expect(report.security.comparison.length).toBeGreaterThan(0);
    expect(report.disclaimer).toMatch(/estimates only/i);
    expect(report.disclaimer).toMatch(/no warranty/i);
  });

  it('dates itself', () => {
    expect(report.date).toBe('2026-12-29');
  });
});

describe('verdictLine', () => {
  it('says which way is cheaper today and when that flips', () => {
    const plan = createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, today);
    expect(verdictLine(plan)).toBe(
      'A cloud API is cheaper today, by about $3,639 a month. Self-hosting does not get cheaper up to 10x usage.',
    );
  });

  it('says when self-hosting is cheaper', () => {
    const cheapGpus = {
      ...TEST_ASSUMPTIONS,
      modelSizes: {
        ...TEST_ASSUMPTIONS.modelSizes,
        small: {
          ...TEST_ASSUMPTIONS.modelSizes.small,
          gpuUsdPerHour: 0.001,
        },
      },
    };
    const plan = createPlan(DOC_DEFAULT_INPUTS, cheapGpus, today);
    expect(verdictLine(plan)).toMatch(/^Self-hosting is cheaper today/);
  });

  it('says nothing when only one way was asked for', () => {
    const plan = createPlan(
      {...DOC_DEFAULT_INPUTS, hosting: 'cloud'},
      TEST_ASSUMPTIONS,
      today,
    );
    expect(verdictLine(plan)).toBe('');
  });
});

describe('reportModel edge cases', () => {
  it('says not asked for a hosting that was left out', () => {
    const cloud = reportModel(
      createPlan(
        {...DOC_DEFAULT_INPUTS, hosting: 'cloud'},
        TEST_ASSUMPTIONS,
        today,
      ),
      TEST_ASSUMPTIONS,
    );
    expect(cloud.figures[2]?.value).toBe('Not asked');
    const self = reportModel(
      createPlan(
        {...DOC_DEFAULT_INPUTS, hosting: 'self-hosted'},
        TEST_ASSUMPTIONS,
        today,
      ),
      TEST_ASSUMPTIONS,
    );
    expect(self.figures[1]?.value).toBe('Not asked');
  });

  it('names GPUs per copy for a big model and handles no fit', () => {
    const big = {
      ...TEST_ASSUMPTIONS,
      modelSizes: {
        ...TEST_ASSUMPTIONS.modelSizes,
        large: {...TEST_ASSUMPTIONS.modelSizes.large, modelMemoryGb: 300},
      },
    };
    const coding = reportModel(
      createPlan({...DOC_DEFAULT_INPUTS, workType: 'coding'}, big, today),
      big,
    );
    expect(coding.figures[2]?.value).toContain('4 per model copy');
    const none = createPlan(
      {
        ...DOC_DEFAULT_INPUTS,
        tokenProfile: {tokensInPerPrompt: 900_000, tokensOutPerPrompt: 1000},
      },
      TEST_ASSUMPTIONS,
      today,
    );
    expect(reportModel(none, TEST_ASSUMPTIONS).figures[0]?.value).toBe(
      'None fits',
    );
    expect(verdictLine(none)).toBe('');
  });

  it('says every figure has a source when none is an estimate', () => {
    const plan = createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, today);
    const noEstimates = {
      ...plan,
      data: {
        ...plan.data,
        freshness: {...plan.data.freshness, estimatedFields: []},
      },
    };
    expect(reportModel(noEstimates, TEST_ASSUMPTIONS).estimates).toBe(
      'Every figure has a dated source.',
    );
  });
});
