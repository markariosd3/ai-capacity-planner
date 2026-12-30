import {describe, expect, it} from 'vitest';
import {DEFAULT_INPUTS, resolveInputs} from '../src/core/inputs';
import {PRESETS, presetInputs} from '../src/web/presets';

describe('presets', () => {
  it('has a few named starting points with unique ids', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const preset of PRESETS) {
      expect(preset.label).not.toBe('');
      expect(preset.blurb).not.toBe('');
    }
  });

  it('gives inputs that pass the checks', () => {
    for (const preset of PRESETS) {
      expect(resolveInputs(presetInputs(preset.id)).ok, preset.id).toBe(true);
    }
  });

  it('falls back to the defaults for an unknown preset', () => {
    expect(presetInputs('nope')).toEqual(DEFAULT_INPUTS);
  });
});
