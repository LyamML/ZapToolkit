import { describe, expect, it } from 'vitest';

import { pdfOrganizer } from './definition';
import { PRESETS, isPresetName, presetFor } from './presets';

describe('organiser presets', () => {
  it('has a preset for every alias of the organiser', () => {
    for (const alias of pdfOrganizer.aliases) {
      expect(isPresetName(alias.preset), alias.path).toBe(true);
    }
  });

  it('returns the preset of a known name', () => {
    expect(presetFor('merge')).toBe(PRESETS.merge);
  });

  it('refuses an unknown name instead of falling back silently', () => {
    expect(isPresetName('mrege')).toBe(false);
    expect(() => presetFor('mrege')).toThrow(RangeError);
  });

  it('does not take inherited object keys for preset names', () => {
    expect(isPresetName('toString')).toBe(false);
  });
});
