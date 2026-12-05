import { HexColor } from './HexColor';
import { QrError } from './QrError';

describe('HexColor', () => {
  it.each(['#1c1a14', '#1C1A14', '#FfFfFf', '#000000'])('accepts %s', (text) => {
    expect(HexColor.parse(text).toString()).toBe(text.toUpperCase());
  });

  it.each(['#12345', '#1234567', 'red', '1C1A14', '#GGGGGG', 'red;" onload="x', ' #1C1A14', ''])(
    'refuses %j: only #RRGGBB reaches a file',
    (text) => {
      expect(() => HexColor.parse(text)).toThrow(
        expect.objectContaining({ code: 'invalid-color' }) as QrError,
      );
    },
  );

  it('says whether a text is a colour without throwing', () => {
    expect(HexColor.isValid('#ffd500')).toBe(true);
    expect(HexColor.isValid('#ffd50')).toBe(false);
  });

  it('gives the relative luminance of WCAG', () => {
    expect(HexColor.parse('#000000').luminance()).toBe(0);
    expect(HexColor.parse('#FFFFFF').luminance()).toBe(1);
    expect(HexColor.parse('#808080').luminance()).toBeCloseTo(0.2159, 3);
  });

  it('gives the channels for a canvas', () => {
    expect(HexColor.parse('#1C1A14').rgb()).toEqual([0x1c, 0x1a, 0x14]);
  });

  it('measures contrast both ways', () => {
    const black = HexColor.parse('#000000');
    const white = HexColor.parse('#FFFFFF');

    expect(black.contrastWith(white)).toBe(21);
    expect(white.contrastWith(black)).toBe(21);
    expect(black.contrastWith(black)).toBe(1);
  });

  it('compares two colours', () => {
    expect(HexColor.parse('#abcdef').equals(HexColor.parse('#ABCDEF'))).toBe(true);
    expect(HexColor.parse('#abcdef').equals(HexColor.parse('#ABCDEE'))).toBe(false);
  });

  it('is a QrError when refused', () => {
    expect(() => HexColor.parse('nope')).toThrow(QrError);
  });
});
