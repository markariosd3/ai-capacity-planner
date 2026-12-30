import {describe, expect, it} from 'vitest';
import {GROWTH_CURVE_MULTIPLIERS, growthCurve} from '../src/core/growth';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('GROWTH_CURVE_MULTIPLIERS', () => {
  it('runs from 1x to 10x in half steps', () => {
    expect(GROWTH_CURVE_MULTIPLIERS[0]).toBe(1);
    expect(GROWTH_CURVE_MULTIPLIERS.at(-1)).toBe(10);
    expect(GROWTH_CURVE_MULTIPLIERS).toHaveLength(19);
  });
});

describe('growthCurve', () => {
  it('has one point per multiplier, each with every size', () => {
    const curve = growthCurve(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS);
    expect(curve.points).toHaveLength(19);
    expect(curve.points[0]?.sizes.map((s) => s.size)).toEqual([
      'small',
      'medium',
      'large',
    ]);
  });

  it('finds no server limit for quick chat at the default inputs', () => {
    const curve = growthCurve(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS);
    expect(curve.outgrowsServerAt).toEqual({
      small: null,
      medium: null,
      large: null,
    });
  });

  it('finds where large outgrows one 8-GPU server for coding', () => {
    // Large needs ceil(222.2m / 300) + 1 GPUs, which passes 8 at m = 9.5.
    const curve = growthCurve(
      {...DOC_DEFAULT_INPUTS, workType: 'coding'},
      TEST_ASSUMPTIONS,
    );
    expect(curve.outgrowsServerAt.large).toBe(9.5);
  });

  it('finds where self-hosting large becomes cheaper for quick chat', () => {
    // Large: cloud costs $1,260m; 2 GPUs ($3,650) carry it to m = 4.5.
    // At m = 3 the cloud costs $3,780, so self-hosting wins from there.
    // Small and medium stay cheaper in the cloud all the way to 10x.
    const curve = growthCurve(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS);
    expect(curve.selfHostingCheaperFrom).toEqual({
      small: null,
      medium: null,
      large: 3,
    });
  });

  it('finds where self-hosting becomes cheaper for long documents', () => {
    // Medium: cloud costs $1,512m; 2 GPUs cost $3,650, cheaper from m = 2.5.
    const curve = growthCurve(
      {...DOC_DEFAULT_INPUTS, workType: 'long-documents'},
      TEST_ASSUMPTIONS,
    );
    expect(curve.selfHostingCheaperFrom.medium).toBe(2.5);
    expect(curve.selfHostingCheaperFrom.large).toBe(1);
  });

  it('accepts a custom set of multipliers', () => {
    const curve = growthCurve(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS, [1, 3]);
    expect(curve.points.map((p) => p.multiplier)).toEqual([1, 3]);
  });
});
