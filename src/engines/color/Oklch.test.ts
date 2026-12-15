import { Color } from './Color';
import { fromOklch, toOklch } from './Oklch';

function color(text: string): Color {
  const parsed = Color.parse(text);
  if (parsed === undefined) throw new Error(text);
  return parsed;
}

describe('toOklch', () => {
  it('gives the OKLCH values of the references', () => {
    const red = toOklch(color('#ff0000'));
    expect(red.l).toBeCloseTo(0.628, 3);
    expect(red.c).toBeCloseTo(0.2577, 3);
    expect(red.h).toBeCloseTo(29.23, 1);
    expect(toOklch(color('#ffffff')).l).toBeCloseTo(1, 4);
    expect(toOklch(color('#000000')).l).toBe(0);
    expect(toOklch(color('#808080')).c).toBeLessThan(0.0001);
  });
});

describe('fromOklch', () => {
  it.each(['#336699', '#ff0000', '#00ff00', '#ffcc00', '#123456', '#ffffff', '#000000', '#7a7a7a'])(
    'brings %s back from its own OKLCH values',
    (hex) => {
      expect(fromOklch(toOklch(color(hex))).toHex()).toBe(hex);
    },
  );

  it('keeps the alpha it is given', () => {
    expect(fromOklch({ l: 0.5, c: 0.1, h: 200 }, 0.4).alpha).toBe(0.4);
  });

  it('brings a colour out of the sRGB gamut back in by lowering its chroma, keeping lightness and hue', () => {
    const wanted = { l: 0.9, c: 0.3, h: 29 };
    const mapped = toOklch(fromOklch(wanted));
    expect(mapped.l).toBeCloseTo(0.9, 1);
    expect(mapped.c).toBeLessThan(0.3);
    expect(mapped.h).toBeCloseTo(29, -1);
  });
});
