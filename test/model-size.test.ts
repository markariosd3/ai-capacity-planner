import {describe, expect, it} from 'vitest';
import {recommendModelSize} from '../src/core/model-size';
import {TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('recommendModelSize', () => {
  it('picks small for quick chat because nothing smaller exists', () => {
    expect(
      recommendModelSize(
        'quick-chat',
        {tokensInPerPrompt: 500, tokensOutPerPrompt: 300},
        TEST_ASSUMPTIONS,
      ),
    ).toEqual({fits: true, size: 'small', decidedBy: 'smallest-size'});
  });

  it.each([
    ['long-documents', 'medium'],
    ['coding', 'large'],
  ] as const)('lets the quality tier decide for %s', (workType, size) => {
    expect(
      recommendModelSize(
        workType,
        TEST_ASSUMPTIONS.workTypes[workType],
        TEST_ASSUMPTIONS,
      ),
    ).toEqual({fits: true, size, decidedBy: 'quality-tier'});
  });

  it('lets the context window decide when prompts are too long for small', () => {
    // 70,300 tokens is over half of small's 128k window, under half of 200k.
    expect(
      recommendModelSize(
        'quick-chat',
        {tokensInPerPrompt: 70_000, tokensOutPerPrompt: 300},
        TEST_ASSUMPTIONS,
      ),
    ).toEqual({fits: true, size: 'medium', decidedBy: 'context-window'});
  });

  it('accepts a prompt that exactly fills the allowed share of the window', () => {
    expect(
      recommendModelSize(
        'quick-chat',
        {tokensInPerPrompt: 63_700, tokensOutPerPrompt: 300},
        TEST_ASSUMPTIONS,
      ),
    ).toEqual({fits: true, size: 'small', decidedBy: 'smallest-size'});
  });

  it('reports that nothing fits when every window is too small', () => {
    expect(
      recommendModelSize(
        'coding',
        {tokensInPerPrompt: 150_000, tokensOutPerPrompt: 1000},
        TEST_ASSUMPTIONS,
      ),
    ).toEqual({fits: false, decidedBy: 'context-window'});
  });
});
