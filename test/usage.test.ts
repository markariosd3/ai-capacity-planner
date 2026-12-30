import {describe, expect, it} from 'vitest';
import {applyUsage, parseUsageCsv, summarizeUsage} from '../src/core/usage';
import {DOC_DEFAULT_INPUTS} from './fixtures/assumptions';

const SAMPLE = [
  'user,timestamp,tokens_in,tokens_out',
  'ana,2026-12-01T09:05:00Z,1000,200',
  'ana,2026-12-01T09:40:00Z,3000,400',
  'ben,2026-12-01T14:00:00Z,2000,300',
  'ana,2026-12-02T10:00:00Z,2000,100',
].join('\n');

describe('parseUsageCsv', () => {
  it('reads each row into a typed record', () => {
    const {records, errors} = parseUsageCsv(SAMPLE);
    expect(errors).toEqual([]);
    expect(records).toHaveLength(4);
    expect(records[0]).toEqual({
      user: 'ana',
      timestamp: new Date('2026-12-01T09:05:00Z'),
      tokensIn: 1000,
      tokensOut: 200,
    });
  });

  it('accepts headers in any case and order, with spaces around them', () => {
    const text =
      'Tokens_Out, USER ,timestamp,tokens_in\n5,ana,2026-12-01T09:00:00Z,7';
    const {records} = parseUsageCsv(text);
    expect(records[0]?.tokensIn).toBe(7);
    expect(records[0]?.tokensOut).toBe(5);
  });

  it('names missing columns', () => {
    const {records, errors} = parseUsageCsv('user,timestamp\nana,2026-12-01');
    expect(records).toEqual([]);
    expect(errors).toEqual([
      {line: 1, message: 'Missing column(s): tokens_in, tokens_out.'},
    ]);
  });

  it('skips bad rows, says which line, and keeps the good ones', () => {
    const text = [
      'user,timestamp,tokens_in,tokens_out',
      'ana,not-a-date,1,1',
      ',2026-12-01T09:00:00Z,1,1',
      'ana,2026-12-01T09:00:00Z,-5,1',
      'ana,2026-12-01T09:00:00Z,1.5,1',
      'ana,2026-12-01T09:00:00Z,10,20',
    ].join('\n');
    const {records, errors} = parseUsageCsv(text);
    expect(records).toHaveLength(1);
    expect(errors.map((e) => e.line)).toEqual([2, 3, 4, 5]);
  });

  it('ignores blank lines', () => {
    const {records, errors} = parseUsageCsv(`${SAMPLE}\n\n`);
    expect(records).toHaveLength(4);
    expect(errors).toEqual([]);
  });
});

describe('summarizeUsage', () => {
  it('measures averages from the records', () => {
    const summary = summarizeUsage(parseUsageCsv(SAMPLE).records);
    expect(summary).toEqual({
      ok: true,
      value: {
        prompts: 4,
        activeUsers: 2,
        days: 2,
        tokensInPerPrompt: 2000,
        tokensOutPerPrompt: 250,
        // 4 prompts over 2 users over 2 days.
        promptsPerActiveUserPerDay: 1,
        // Day 1: 2 of 3 in the 09:00 hour. Day 2: 1 of 1. Average 0.8333.
        busiestHourShare: (2 / 3 + 1) / 2,
      },
    });
  });

  it('refuses to summarize an empty file', () => {
    expect(summarizeUsage([])).toEqual({
      ok: false,
      error: 'The usage file has no valid rows.',
    });
  });
});

describe('applyUsage', () => {
  const summary = {
    prompts: 4,
    activeUsers: 100,
    days: 2,
    tokensInPerPrompt: 2000,
    tokensOutPerPrompt: 250,
    promptsPerActiveUserPerDay: 7,
    busiestHourShare: 0.3,
  };

  it('replaces the guessed inputs with measured ones', () => {
    expect(applyUsage(DOC_DEFAULT_INPUTS, summary)).toEqual({
      ...DOC_DEFAULT_INPUTS,
      shareUsingAi: 0.2,
      promptsPerPersonPerDay: 7,
      busiestHourShare: 0.3,
      tokenProfile: {tokensInPerPrompt: 2000, tokensOutPerPrompt: 250},
    });
  });

  it('caps the share at everyone when the file has more users than staff', () => {
    const inputs = {...DOC_DEFAULT_INPUTS, employees: 50};
    expect(applyUsage(inputs, summary).shareUsingAi).toBe(1);
  });
});
