import {describe, expect, it} from 'vitest';
import rawData from '../data/assumptions.json';
import {DEFAULT_ASSUMPTIONS, parseAssumptions} from '../src/core/assumptions';
import {TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('parseAssumptions', () => {
  it('accepts the shipped data file', () => {
    expect(parseAssumptions(rawData).ok).toBe(true);
  });

  it('exposes the shipped data as DEFAULT_ASSUMPTIONS', () => {
    expect(DEFAULT_ASSUMPTIONS.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('accepts the test fixture', () => {
    expect(parseAssumptions(TEST_ASSUMPTIONS)).toEqual({
      ok: true,
      value: TEST_ASSUMPTIONS,
    });
  });

  it('names each bad or missing number', () => {
    const broken = {
      ...TEST_ASSUMPTIONS,
      hoursPerMonth: -1,
      modelSizes: {
        ...TEST_ASSUMPTIONS.modelSizes,
        small: {...TEST_ASSUMPTIONS.modelSizes.small, gpuUsdPerHour: 'cheap'},
      },
    };
    const result = parseAssumptions(broken);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toEqual([
      'hoursPerMonth must be a positive number.',
      'modelSizes.small.gpuUsdPerHour must be a positive number.',
    ]);
  });

  it('rejects a missing work type or size', () => {
    const {coding: _coding, ...workTypes} = TEST_ASSUMPTIONS.workTypes;
    const result = parseAssumptions({...TEST_ASSUMPTIONS, workTypes});
    expect(!result.ok && result.error).toEqual([
      'workTypes.coding is missing.',
    ]);
  });

  it('rejects a bad date, status or minimum size', () => {
    const result = parseAssumptions({
      ...TEST_ASSUMPTIONS,
      asOf: 'last week',
      status: 'guess',
      contextFillLimit: 2,
      workTypes: {
        ...TEST_ASSUMPTIONS.workTypes,
        coding: {...TEST_ASSUMPTIONS.workTypes.coding, minimumSize: 'huge'},
      },
    });
    expect(!result.ok && result.error).toEqual([
      'asOf must be a date like 2026-12-16.',
      'status must be placeholder, partly-sourced or sourced.',
      'contextFillLimit must be more than 0 and at most 1.',
      'workTypes.coding.minimumSize must be small, medium or large.',
    ]);
  });

  it('rejects bad multi-GPU and freshness settings', () => {
    const result = parseAssumptions({
      ...TEST_ASSUMPTIONS,
      maxAgeDays: 2.5,
      multiGpuOverhead: 1,
      modelSizes: {
        ...TEST_ASSUMPTIONS.modelSizes,
        large: {...TEST_ASSUMPTIONS.modelSizes.large, modelMemoryGb: 0},
      },
    });
    expect(!result.ok && result.error).toEqual([
      'maxAgeDays must be a whole number of at least 1.',
      'multiGpuOverhead must be at least 0 and under 1.',
      'modelSizes.large.modelMemoryGb must be a positive number.',
    ]);
  });

  it('rejects a source with a bad date, address or figure path', () => {
    const result = parseAssumptions({
      ...TEST_ASSUMPTIONS,
      sources: [
        {
          id: 'bad',
          label: 'Bad',
          url: 'http://example.com',
          checked: 'soon',
          covers: ['modelSizes.small.nothing'],
        },
      ],
    });
    expect(!result.ok && result.error).toEqual([
      'sources[0].url must start with https://.',
      'sources[0].checked must be a date like 2026-12-16.',
      'sources[0].covers names modelSizes.small.nothing, which is not a figure.',
    ]);
  });

  it('rejects sources that are not a list', () => {
    const result = parseAssumptions({...TEST_ASSUMPTIONS, sources: {}});
    expect(!result.ok && result.error).toEqual(['sources must be a list.']);
  });

  it('rejects something that is not an object', () => {
    expect(parseAssumptions([])).toEqual({
      ok: false,
      error: ['Assumptions must be a JSON object.'],
    });
  });
});
