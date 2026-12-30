import {describe, expect, it} from 'vitest';
import {DEFAULT_INPUTS, resolveInputs} from '../src/core/inputs';
import {DOC_DEFAULT_INPUTS} from './fixtures/assumptions';

describe('DEFAULT_INPUTS', () => {
  it('matches the defaults in the requirements doc', () => {
    expect(DEFAULT_INPUTS).toEqual(DOC_DEFAULT_INPUTS);
  });
});

describe('resolveInputs', () => {
  it('fills everything left out with defaults', () => {
    expect(resolveInputs({})).toEqual({ok: true, value: DEFAULT_INPUTS});
  });

  it('keeps the values it is given', () => {
    const result = resolveInputs({employees: 1000, workType: 'coding'});
    expect(result).toEqual({
      ok: true,
      value: {...DEFAULT_INPUTS, employees: 1000, workType: 'coding'},
    });
  });

  it('accepts a measured token profile', () => {
    const tokenProfile = {tokensInPerPrompt: 900, tokensOutPerPrompt: 400};
    const result = resolveInputs({tokenProfile});
    expect(result.ok && result.value.tokenProfile).toEqual(tokenProfile);
  });

  it('rejects input that is not an object', () => {
    expect(resolveInputs('500')).toEqual({
      ok: false,
      errors: [{field: '', message: 'Inputs must be a JSON object.'}],
    });
    expect(resolveInputs(null).ok).toBe(false);
    expect(resolveInputs([1]).ok).toBe(false);
  });

  it.each([
    ['employees', 0],
    ['employees', 12.5],
    ['employees', 10_000_001],
    ['employees', '500'],
    ['shareUsingAi', -0.1],
    ['shareUsingAi', 1.5],
    ['promptsPerPersonPerDay', -1],
    ['promptsPerPersonPerDay', Number.NaN],
    ['workType', 'poetry'],
    ['workingDaysPerMonth', 0],
    ['workingDaysPerMonth', 32],
    ['busiestHourShare', 0],
    ['busiestHourShare', 1.01],
    ['burstFactor', 0.5],
    ['hosting', 'moon'],
    ['growthMultipliers', []],
    ['growthMultipliers', [1, -2]],
    ['growthMultipliers', 'x'],
    ['growthMultipliers', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
    ['tokenProfile', {tokensInPerPrompt: 0, tokensOutPerPrompt: 1}],
    ['tokenProfile', 'big'],
  ])('rejects %s = %j and names the field', (field, value) => {
    const result = resolveInputs({[field]: value});
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.map((e) => e.field)).toContain(
        field === 'tokenProfile' && typeof value === 'object'
          ? 'tokenProfile.tokensInPerPrompt'
          : field,
      );
    }
  });

  it('rejects fields it does not know, so typos are not silently ignored', () => {
    const result = resolveInputs({employes: 500});
    expect(result).toEqual({
      ok: false,
      errors: [{field: 'employes', message: 'Unknown field.'}],
    });
  });

  it('reports every problem at once', () => {
    const result = resolveInputs({employees: -1, workType: 'x'});
    expect(!result.ok && result.errors).toHaveLength(2);
  });
});
