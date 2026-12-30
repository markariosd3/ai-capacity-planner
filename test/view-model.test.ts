import {describe, expect, it} from 'vitest';
import {createPlan} from '../src/core/plan';
import {
  applyAssumptionEdits,
  assumptionFields,
  chartPanels,
  formToRawInputs,
  inputsToFormValues,
  jumpPointNotes,
} from '../src/web/view-model';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('formToRawInputs', () => {
  it('turns form text into planner inputs, percents into fractions', () => {
    expect(
      formToRawInputs({
        employees: '1,000',
        shareUsingAi: '25',
        promptsPerPersonPerDay: '12.5',
        workType: 'coding',
        workingDaysPerMonth: '20',
        busiestHourShare: '15',
        burstFactor: '3',
        hosting: 'cloud',
        growthMultipliers: '1, 2, 4',
      }),
    ).toEqual({
      employees: 1000,
      shareUsingAi: 0.25,
      promptsPerPersonPerDay: 12.5,
      workType: 'coding',
      workingDaysPerMonth: 20,
      busiestHourShare: 0.15,
      burstFactor: 3,
      hosting: 'cloud',
      growthMultipliers: [1, 2, 4],
    });
  });

  it('passes unreadable numbers on as NaN so validation names the field', () => {
    const raw = formToRawInputs({employees: 'many'});
    expect(raw.employees).toBeNaN();
  });

  it('leaves out fields the form did not send', () => {
    expect(formToRawInputs({workType: 'coding'})).toEqual({workType: 'coding'});
  });
});

describe('inputsToFormValues', () => {
  it('is the inverse of formToRawInputs', () => {
    const values = inputsToFormValues(DOC_DEFAULT_INPUTS);
    expect(values.shareUsingAi).toBe('40');
    expect(values.growthMultipliers).toBe('1, 2, 5');
    const {tokenProfile: _ignored, ...plain} = DOC_DEFAULT_INPUTS;
    expect(formToRawInputs(values)).toEqual(plain);
  });
});

describe('chartPanels', () => {
  const plan = createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS);
  const panels = chartPanels(plan);

  it('has one panel per size with a point per growth step', () => {
    expect(panels.map((p) => p.size)).toEqual(['small', 'medium', 'large']);
    expect(panels[0]?.points).toHaveLength(19);
    expect(panels[0]?.points[0]).toEqual({
      multiplier: 1,
      cloudUsd: plan.growth.points[0]?.sizes[0]?.cloudMonthlyUsd,
      selfHostedUsd: 3650,
      gpus: 2,
    });
  });

  it('carries the crossover and server limit for each size', () => {
    expect(panels[2]).toMatchObject({
      selfHostingCheaperFrom: 3,
      outgrowsServerAt: null,
    });
  });
});

describe('jumpPointNotes', () => {
  it('says where each size changes, in plain words', () => {
    const plan = createPlan(
      {...DOC_DEFAULT_INPUTS, workType: 'coding'},
      TEST_ASSUMPTIONS,
    );
    // Medium: cloud $1,008m against 2 GPUs ($3,650), cheaper from 4x.
    expect(jumpPointNotes(plan, 8)).toEqual([
      'Medium: self-hosting is cheaper from 4x usage.',
      'Large: self-hosting is cheaper from 1x usage.',
      'Large: outgrows one 8-GPU server at 9.5x usage.',
    ]);
  });

  it('says so when nothing changes up to 10x', () => {
    const plan = createPlan(
      {...DOC_DEFAULT_INPUTS, employees: 1, hosting: 'cloud'},
      TEST_ASSUMPTIONS,
    );
    expect(jumpPointNotes(plan, 8)).toEqual([
      'No size changes between cloud and self-hosting, or outgrows one server, up to 10x usage.',
    ]);
  });
});

describe('assumptionFields', () => {
  it('lists every editable number with its path and value', () => {
    const fields = assumptionFields(TEST_ASSUMPTIONS);
    expect(fields).toContainEqual({
      path: 'modelSizes.large.gpuUsdPerHour',
      group: 'Large model',
      label: 'GPU cost, $ per hour',
      value: 2.5,
    });
    expect(fields).toContainEqual({
      path: 'workTypes.coding.tokensInPerPrompt',
      group: 'Coding',
      label: 'Tokens in per prompt',
      value: 3000,
    });
    expect(fields.map((f) => f.path)).toContain('hoursPerMonth');
  });
});

describe('applyAssumptionEdits', () => {
  it('returns new assumptions with the edits applied', () => {
    const result = applyAssumptionEdits(TEST_ASSUMPTIONS, {
      'modelSizes.small.gpuUsdPerHour': '4',
      gpusPerServer: '4',
    });
    expect(result.ok && result.value.modelSizes.small.gpuUsdPerHour).toBe(4);
    expect(result.ok && result.value.gpusPerServer).toBe(4);
    expect(TEST_ASSUMPTIONS.modelSizes.small.gpuUsdPerHour).toBe(2.5);
  });

  it('reports a bad edit', () => {
    const result = applyAssumptionEdits(TEST_ASSUMPTIONS, {
      'modelSizes.small.gpuUsdPerHour': '-1',
    });
    expect(result).toEqual({
      ok: false,
      error: ['modelSizes.small.gpuUsdPerHour must be a positive number.'],
    });
  });

  it('refuses a path it does not know', () => {
    const result = applyAssumptionEdits(TEST_ASSUMPTIONS, {'a.b': '1'});
    expect(result).toEqual({ok: false, error: ['Unknown assumption: a.b.']});
  });
});
