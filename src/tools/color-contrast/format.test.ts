import { lcText, ratioText } from './format';

describe('format', () => {
  it('writes ratios with the decimal mark of the language', () => {
    expect(ratioText(4.47, 'en')).toBe('4.47');
    expect(ratioText(4.47, 'fr')).toBe('4,47');
    expect(ratioText(21, 'en')).toBe('21');
  });

  it('writes an APCA Lc to one decimal, with a minus sign only when negative', () => {
    expect(lcText(63.06, 'en')).toBe('63.1');
    expect(lcText(-68.54, 'en')).toBe('−68.5');
    expect(lcText(-68.54, 'fr')).toBe('−68,5');
    expect(lcText(0, 'en')).toBe('0');
    expect(lcText(-0.01, 'en')).toBe('0');
  });
});
