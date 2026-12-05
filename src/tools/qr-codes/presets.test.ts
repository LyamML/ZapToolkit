import { LOCALES } from '../../app/i18n/Locale';
import { qrCodes } from './definition';
import { GUIDES, PRESETS, isPresetName, presetFor } from './presets';

describe('QR presets', () => {
  it('has a preset for every alias of the tool', () => {
    for (const alias of qrCodes.aliases) {
      expect(isPresetName(alias.preset), alias.path).toBe(true);
    }
  });

  it.each([
    ['/everyday/qr-code', { mode: 'create', kind: 'text' }],
    ['/everyday/qr-code/wifi', { mode: 'create', kind: 'wifi' }],
    ['/everyday/qr-code/contact', { mode: 'create', kind: 'contact' }],
    ['/everyday/qr-code/scan', { mode: 'read' }],
  ])('opens %s on the right mode and template', (path, expected) => {
    const alias = qrCodes.aliases.find((entry) => entry.path === path);

    expect(alias && presetFor(alias.preset)).toMatchObject(expected);
  });

  it('refuses an unknown name instead of falling back silently', () => {
    expect(isPresetName('scna')).toBe(false);
    expect(isPresetName('toString')).toBe(false);
    expect(() => presetFor('scna')).toThrow(RangeError);
    expect(presetFor('scan')).toBe(PRESETS.scan);
  });

  it('guides each mode in every language, with the same number of lines', () => {
    for (const guide of Object.values(GUIDES)) {
      for (const locale of LOCALES) {
        expect(guide[locale].steps).toHaveLength(guide.en.steps.length);
        expect(guide[locale].tips).toHaveLength(guide.en.tips.length);
      }
    }
  });
});
