import { HexColor } from './HexColor';
import { QrStyle } from './QrStyle';

describe('QrStyle', () => {
  it('starts with the defaults of D-043: ink on white, a margin of 4, no logo', () => {
    const style = QrStyle.standard();

    expect(style.foreground.toString()).toBe('#1C1A14');
    expect(style.background.toString()).toBe('#FFFFFF');
    expect(style.marginModules).toBe(4);
    expect(style.logoSize).toBe('none');
    expect(style.warnings()).toEqual([]);
  });

  it.each([
    ['none', 0],
    ['small', 0.14],
    ['medium', 0.2],
    ['large', 0.25],
  ] as const)('gives a %s logo %s of the side of the code', (logoSize, ratio) => {
    expect(QrStyle.standard().with({ logoSize }).logoRatio()).toBe(ratio);
  });

  it('measures the contrast between modules and background', () => {
    const style = QrStyle.standard().with({
      foreground: HexColor.parse('#000000'),
      background: HexColor.parse('#FFFFFF'),
    });

    expect(style.contrastRatio()).toBe(21);
  });

  it('warns about a contrast under 4:1', () => {
    const style = QrStyle.standard().with({ foreground: HexColor.parse('#999999') });

    expect(style.contrastRatio()).toBeLessThan(4);
    expect(style.warnings()).toContain('low-contrast');
  });

  it('warns about light modules on a dark background', () => {
    const style = QrStyle.standard().with({
      foreground: HexColor.parse('#FFFFFF'),
      background: HexColor.parse('#000000'),
    });

    expect(style.warnings()).toEqual(['inverted']);
  });

  it('warns about a margin under the 4 modules of the standard', () => {
    expect(QrStyle.standard().with({ marginModules: 3 }).warnings()).toEqual(['small-margin']);
    expect(QrStyle.standard().with({ marginModules: 0 }).marginModules).toBe(0);
  });

  it.each([-1, 11, 2.5, Number.NaN])('refuses a margin of %s modules', (marginModules) => {
    expect(() => QrStyle.standard().with({ marginModules })).toThrow(RangeError);
  });

  it('is immutable: a change gives a new style', () => {
    const style = QrStyle.standard();
    const changed = style.with({ marginModules: 2 });

    expect(style.marginModules).toBe(4);
    expect(changed).not.toBe(style);
  });

  it('centres the logo on the symbol, in modules', () => {
    const box = QrStyle.standard().with({ logoSize: 'medium' }).logoBox(25);

    expect(box).toEqual({ x: 10, y: 10, size: 5 });
  });

  it('has no logo box without a logo', () => {
    expect(QrStyle.standard().logoBox(25)).toBeUndefined();
  });

  it('lists the smaller logo sizes, for “Shrink the logo”', () => {
    expect(QrStyle.smallerLogo('large')).toBe('medium');
    expect(QrStyle.smallerLogo('medium')).toBe('small');
    expect(QrStyle.smallerLogo('small')).toBeUndefined();
    expect(QrStyle.smallerLogo('none')).toBeUndefined();
  });
});
