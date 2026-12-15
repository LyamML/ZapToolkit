import { nameOf } from './CharacterNames';

describe('nameOf', () => {
  it('names the invisible characters that matter', () => {
    expect(nameOf(0x00a0)).toBe('NO-BREAK SPACE');
    expect(nameOf(0x202f)).toBe('NARROW NO-BREAK SPACE');
    expect(nameOf(0x200b)).toBe('ZERO WIDTH SPACE');
    expect(nameOf(0x200c)).toBe('ZERO WIDTH NON-JOINER');
    expect(nameOf(0x200d)).toBe('ZERO WIDTH JOINER');
    expect(nameOf(0xfeff)).toBe('ZERO WIDTH NO-BREAK SPACE (BYTE ORDER MARK)');
    expect(nameOf(0x00ad)).toBe('SOFT HYPHEN');
    expect(nameOf(0x202e)).toBe('RIGHT-TO-LEFT OVERRIDE');
    expect(nameOf(0x2028)).toBe('LINE SEPARATOR');
  });

  it('names the controls and the typographic punctuation', () => {
    expect(nameOf(0x0009)).toBe('CHARACTER TABULATION');
    expect(nameOf(0x000a)).toBe('LINE FEED');
    expect(nameOf(0x000d)).toBe('CARRIAGE RETURN');
    expect(nameOf(0x2019)).toBe('RIGHT SINGLE QUOTATION MARK');
    expect(nameOf(0x201c)).toBe('LEFT DOUBLE QUOTATION MARK');
    expect(nameOf(0x2013)).toBe('EN DASH');
    expect(nameOf(0x2014)).toBe('EM DASH');
    expect(nameOf(0x2026)).toBe('HORIZONTAL ELLIPSIS');
    expect(nameOf(0x20ac)).toBe('EURO SIGN');
  });

  it('names Basic Latin, letters and digits included', () => {
    expect(nameOf(0x0020)).toBe('SPACE');
    expect(nameOf(0x0041)).toBe('LATIN CAPITAL LETTER A');
    expect(nameOf(0x007a)).toBe('LATIN SMALL LETTER Z');
    expect(nameOf(0x0035)).toBe('DIGIT FIVE');
    expect(nameOf(0x0021)).toBe('EXCLAMATION MARK');
    expect(nameOf(0x007f)).toBe('DELETE');
  });

  it('names the Latin-1 letters and symbols', () => {
    expect(nameOf(0x00e9)).toBe('LATIN SMALL LETTER E WITH ACUTE');
    expect(nameOf(0x00c7)).toBe('LATIN CAPITAL LETTER C WITH CEDILLA');
    expect(nameOf(0x00ab)).toBe('LEFT-POINTING DOUBLE ANGLE QUOTATION MARK');
    expect(nameOf(0x00b0)).toBe('DEGREE SIGN');
    expect(nameOf(0x00ff)).toBe('LATIN SMALL LETTER Y WITH DIAERESIS');
  });

  it('names a few more French and typographic characters', () => {
    expect(nameOf(0x0153)).toBe('LATIN SMALL LIGATURE OE');
    expect(nameOf(0x0301)).toBe('COMBINING ACUTE ACCENT');
    expect(nameOf(0x2022)).toBe('BULLET');
    expect(nameOf(0xfe0f)).toBe('VARIATION SELECTOR-16');
    expect(nameOf(0x1f600)).toBe('GRINNING FACE');
  });

  it('names the lookalike letters of Cyrillic and Greek', () => {
    expect(nameOf(0x0430)).toBe('CYRILLIC SMALL LETTER A');
    expect(nameOf(0x03bf)).toBe('GREEK SMALL LETTER OMICRON');
  });

  it('names spaces of the General Punctuation block', () => {
    expect(nameOf(0x2003)).toBe('EM SPACE');
    expect(nameOf(0x2009)).toBe('THIN SPACE');
    expect(nameOf(0x3000)).toBe('IDEOGRAPHIC SPACE');
  });

  it('names regional indicators, tags and CJK ideographs by rule', () => {
    expect(nameOf(0x1f1eb)).toBe('REGIONAL INDICATOR SYMBOL LETTER F');
    expect(nameOf(0xe0041)).toBe('TAG LATIN CAPITAL LETTER A');
    expect(nameOf(0x4e2d)).toBe('CJK UNIFIED IDEOGRAPH-4E2D');
    expect(nameOf(0xfe00)).toBe('VARIATION SELECTOR-1');
  });

  it('says nothing for a character it does not know', () => {
    expect(nameOf(0x0b95)).toBeUndefined();
    expect(nameOf(0x10ffff)).toBeUndefined();
  });
});
