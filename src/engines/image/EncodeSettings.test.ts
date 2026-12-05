import { DEFAULT_SETTINGS, SettingValues } from './EncodeSettings';

describe('EncodeSettings', () => {
  it('starts on Keep, 80 %, the original size, white, no suffix (D-050)', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      format: 'keep',
      quality: 80,
      size: { kind: 'original' },
      background: '#FFFFFF',
      suffix: '',
    });
  });

  it.each([
    [80, 80],
    [0, 1],
    [140, 100],
    [55.6, 56],
    [Number.NaN, 80],
  ])('brings a quality of %s to %s', (value, expected) => {
    expect(SettingValues.quality(value)).toBe(expected);
  });

  it.each([
    ['#ffffff', '#FFFFFF'],
    ['1c1a14', '#1C1A14'],
    [' #fff ', '#FFFFFF'],
    ['#12345', undefined],
    ['red', undefined],
  ])('reads the colour %j as %j', (value, expected) => {
    expect(SettingValues.background(value)).toBe(expected);
  });

  it.each([
    ['1600', 1600],
    ['1 600', 1600],
    ['1 600', 1600],
    ['0', undefined],
    ['12.5', undefined],
    ['', undefined],
    ['abc', undefined],
  ])('reads the side %j as %j', (value, expected) => {
    expect(SettingValues.side(value)).toBe(expected);
  });
});
