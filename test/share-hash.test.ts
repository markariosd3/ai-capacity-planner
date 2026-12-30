import {describe, expect, it} from 'vitest';
import {decodeInputsFromHash, encodeInputsToHash} from '../src/core/share-hash';
import {DOC_DEFAULT_INPUTS} from './fixtures/assumptions';

describe('encodeInputsToHash', () => {
  it('uses only letters, digits and hyphens', () => {
    const hash = encodeInputsToHash({
      ...DOC_DEFAULT_INPUTS,
      promptsPerPersonPerDay: 2.5,
      tokenProfile: {tokensInPerPrompt: 900, tokensOutPerPrompt: 120},
    });
    expect(hash).toMatch(/^[a-z0-9-]+$/);
  });

  it('writes the defaults compactly', () => {
    expect(encodeInputsToHash(DOC_DEFAULT_INPUTS)).toBe(
      'e500-a40-p10-tq-d21-h20-b2-sb-g1x2x5',
    );
  });
});

describe('decodeInputsFromHash', () => {
  it('round-trips every input', () => {
    const inputs = {
      ...DOC_DEFAULT_INPUTS,
      employees: 12_345,
      shareUsingAi: 0.375,
      promptsPerPersonPerDay: 2.5,
      workType: 'coding' as const,
      hosting: 'self-hosted' as const,
      burstFactor: 1.5,
      growthMultipliers: [1, 3.5],
      tokenProfile: {tokensInPerPrompt: 900, tokensOutPerPrompt: 120},
    };
    const decoded = decodeInputsFromHash(`#${encodeInputsToHash(inputs)}`);
    expect(decoded.inputs).toEqual(inputs);
    expect(decoded.ignored).toEqual([]);
  });

  it('returns nothing for an empty hash', () => {
    expect(decodeInputsFromHash('')).toEqual({inputs: {}, ignored: []});
  });

  it('ignores parts it cannot read and says which', () => {
    const decoded = decodeInputsFromHash('#e500-zz9-tx-a');
    expect(decoded.inputs).toEqual({employees: 500});
    expect(decoded.ignored).toEqual(['zz9', 'tx', 'a']);
  });

  it('needs both token sizes before it sets a token profile', () => {
    const decoded = decodeInputsFromHash('#i900');
    expect(decoded.inputs).toEqual({});
    expect(decoded.ignored).toEqual(['i900']);
  });
});
