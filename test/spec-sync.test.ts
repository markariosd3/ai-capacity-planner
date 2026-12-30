import {describe, expect, it} from 'vitest';
import spec from '../docs/openapi.json';
import {DEFAULT_INPUTS, LIMITS} from '../src/core/inputs';
import {HOSTING_OPTIONS, WORK_TYPES} from '../src/core/types';

// The OpenAPI document is written by hand, so these tests keep its limits
// and enums from drifting away from the code that enforces them.
const schemas = spec.components.schemas;
const props = schemas.PlanInputs.properties;

describe('OpenAPI document matches the code', () => {
  it('has the same input limits', () => {
    expect(props.employees.maximum).toBe(LIMITS.maxEmployees);
    expect(props.promptsPerPersonPerDay.maximum).toBe(
      LIMITS.maxPromptsPerPersonPerDay,
    );
    expect(props.burstFactor.maximum).toBe(LIMITS.maxBurstFactor);
    expect(props.growthMultipliers.maxItems).toBe(LIMITS.maxGrowthScenarios);
    expect(props.growthMultipliers.items.maximum).toBe(
      LIMITS.maxGrowthMultiplier,
    );
  });

  it('has the same enums', () => {
    expect(schemas.WorkType.enum).toEqual([...WORK_TYPES]);
    expect(schemas.Hosting.enum).toEqual([...HOSTING_OPTIONS]);
  });

  it('documents the same defaults', () => {
    for (const [field, value] of Object.entries(DEFAULT_INPUTS)) {
      expect(props[field as keyof typeof props], field).toHaveProperty(
        'default',
        value,
      );
    }
  });
});
