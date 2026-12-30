import {describe, expect, it} from 'vitest';
import {csvCell, planToCsv} from '../src/core/export-csv';
import {createPlan} from '../src/core/plan';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('planToCsv', () => {
  const lines = planToCsv(createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS))
    .trimEnd()
    .split('\n');

  it('starts with a header row', () => {
    expect(lines[0]).toBe(
      'usage_multiplier,model_size,prompts_per_month,tokens_in_per_month,' +
        'tokens_out_per_month,peak_requests_per_second,' +
        'peak_output_tokens_per_second,cloud_usd_per_month,self_hosted_gpus,' +
        'self_hosted_usd_per_month,data_as_of',
    );
  });

  it('has one row per scenario and size', () => {
    expect(lines).toHaveLength(1 + 3 * 3);
    expect(lines[1]).toBe(
      '1,small,42000,21000000,12600000,0.1111,33.33,10.71,2,3650,2026-12-16',
    );
  });

  it('leaves cells empty for hosting that was not asked for', () => {
    const csv = planToCsv(
      createPlan({...DOC_DEFAULT_INPUTS, hosting: 'cloud'}, TEST_ASSUMPTIONS),
    );
    expect(csv.split('\n')[1]).toMatch(/,10\.71,,,2026-12-16$/);
  });
});

describe('csvCell', () => {
  it('leaves plain text alone', () => {
    expect(csvCell('Small')).toBe('Small');
  });

  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });
});
