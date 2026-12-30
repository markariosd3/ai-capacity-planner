import {describe, expect, it} from 'vitest';
import {createBrowserApi} from '../src/web/browser-api';
import {TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('createBrowserApi', () => {
  const api = createBrowserApi(() => TEST_ASSUMPTIONS);

  it('plans from partial inputs, like POST /v1/plan', () => {
    const result = api.plan({employees: 100});
    expect(result.ok && result.plan.volume.promptsPerMonth).toBe(8400);
  });

  it('returns field errors instead of throwing', () => {
    expect(api.plan({employees: 'x'})).toEqual({
      ok: false,
      errors: [
        {
          field: 'employees',
          message: 'Must be a number at least 1 and at most 10000000.',
        },
      ],
    });
  });

  it('exposes defaults and the current assumptions', () => {
    expect(api.defaults().employees).toBe(500);
    expect(api.assumptions().asOf).toBe('2026-12-16');
    expect(api.version).toBe('1');
  });

  it('summarizes a usage CSV into planner inputs', () => {
    const result = api.summarizeUsage(
      'user,timestamp,tokens_in,tokens_out\nana,2026-12-01T09:00:00Z,10,5',
      {employees: 10},
    );
    expect(result.ok && result.inputs.shareUsingAi).toBe(0.1);
  });

  it('reports an unusable usage file', () => {
    expect(api.summarizeUsage('nope', {}).ok).toBe(false);
  });
});
