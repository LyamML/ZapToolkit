import { describe, expect, it } from 'vitest';

import { LOCALES } from '../../app/i18n/Locale';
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

  it('guides in every language, with the same number of steps', () => {
    for (const preset of Object.values(PRESETS)) {
      expect(preset.steps.en.length).toBeGreaterThan(0);
      for (const locale of LOCALES) {
        expect(preset.steps[locale]).toHaveLength(preset.steps.en.length);
      }
    }
  });

  it('names the new file in the language of the page, as a safe slug', () => {
    expect(PRESETS.merge.suffix).toEqual({ en: 'merged', fr: 'fusionne' });
    for (const preset of Object.values(PRESETS)) {
      for (const locale of LOCALES) {
        expect(preset.suffix[locale]).toMatch(/^[a-z]+$/);
      }
    }
  });
});
