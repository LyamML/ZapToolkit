import { IMAGE_ALIASES } from './aliases';
import { isPresetName, presetFor } from './presets';

describe('image presets (spec § 1)', () => {
  it('starts the main page on Keep, 80 %, original size', () => {
    expect(presetFor('optimize').settings).toMatchObject({
      format: 'keep',
      quality: 80,
      size: { kind: 'original' },
    });
  });

  it('writes WebP 80 % at 2 560 px for the web', () => {
    expect(presetFor('web').settings).toMatchObject({
      format: 'webp',
      quality: 80,
      size: { kind: 'longest', side: 2560 },
    });
  });

  it('converts to JPEG 85 %, and resizes to 1 920 px with "Other size…" open', () => {
    expect(presetFor('convert').settings).toMatchObject({ format: 'jpeg', quality: 85 });
    expect(presetFor('resize')).toMatchObject({
      settings: { size: { kind: 'longest', side: 1920 } },
      otherSizeOpen: true,
    });
  });

  it('gives each "x to y" address its output format and the format it expects', () => {
    expect(presetFor('webp-to-jpg')).toMatchObject({
      settings: { format: 'jpeg' },
      expects: ['webp'],
    });
    expect(presetFor('svg-to-png')).toMatchObject({
      settings: { format: 'png' },
      expects: ['svg'],
    });
  });

  it('refuses a preset that does not exist', () => {
    expect(isPresetName('toString')).toBe(false);
    expect(() => presetFor('heic-to-jpg')).toThrow(RangeError);
  });

  it('has one alias per address of D-050 § 3, the main page first', () => {
    expect(IMAGE_ALIASES[0].path).toBe('/images/optimize');
    expect(IMAGE_ALIASES.map((alias) => alias.path)).toEqual(
      expect.arrayContaining([
        '/images/optimize-for-web',
        '/images/convert',
        '/images/resize',
        '/images/jpg-to-png',
        '/images/svg-to-png',
      ]),
    );
    expect(IMAGE_ALIASES).toHaveLength(15);
    for (const alias of IMAGE_ALIASES) {
      expect(isPresetName(alias.preset)).toBe(true);
    }
  });
});
