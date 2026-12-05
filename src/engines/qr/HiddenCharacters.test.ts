import { HiddenCharacters } from './HiddenCharacters';

describe('HiddenCharacters', () => {
  it.each([
    ['zero-width space', '\u200B'],
    ['right-to-left mark', '\u200F'],
    ['left-to-right embedding', '\u202A'],
    ['right-to-left override', '\u202E'],
    ['left-to-right isolate', '\u2066'],
    ['pop directional isolate', '\u2069'],
    ['word joiner', '\u2060'],
    ['byte order mark', '\uFEFF'],
    ['soft hyphen', '\u00AD'],
    ['null', '\u0000'],
    ['escape', '\u001B'],
    ['delete', '\u007F'],
    ['C1 control', '\u0085'],
  ])('finds a %s', (_, character) => {
    expect(HiddenCharacters.contains(`a${character}b`)).toBe(true);
  });

  it('leaves ordinary text, tabs and line breaks alone', () => {
    expect(HiddenCharacters.contains('Café\tà\r\nla ligne 😀')).toBe(false);
  });

  it('makes hidden characters visible as their code point', () => {
    expect(HiddenCharacters.reveal('evil\u202Etxt.exe\u200B')).toBe('evil⟨U+202E⟩txt.exe⟨U+200B⟩');
    expect(HiddenCharacters.reveal('\u0000')).toBe('⟨U+0000⟩');
    expect(HiddenCharacters.reveal('a\nb')).toBe('a\nb');
  });

  // Code points are built with fromCodePoint so the source never holds an invisible character.
  const at = (...codes: number[]): string => String.fromCodePoint(...codes);

  it.each([
    0x061c, 0x3164, 0x115f, 0x1160, 0x034f, 0x180e, 0x2028, 0x2029, 0xfe00, 0xfe0f, 0xe0001,
    0xe0041, 0xe007f,
  ])('finds U+%s outside an emoji', (code) => {
    expect(HiddenCharacters.contains(`a${at(code)}b`)).toBe(true);
    expect(HiddenCharacters.reveal(at(code))).toBe(
      `⟨U+${code.toString(16).toUpperCase().padStart(4, '0')}⟩`,
    );
  });

  it.each([
    ['red heart', at(0x2764, 0xfe0f)],
    ['keycap', at(0x31, 0xfe0f, 0x20e3)],
    ['family (zero-width joiners)', at(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467)],
    ['flag of England (tags)', at(0x1f3f4, 0xe0067, 0xe0062, 0xe0065, 0xe006e, 0xe0067, 0xe007f)],
    ['skin tone and joiner', at(0x1f44d, 0x1f3fd, 0x200d, 0x2642, 0xfe0f)],
  ])('leaves a legitimate emoji alone: %s', (_, emoji) => {
    expect(HiddenCharacters.contains(`ok ${emoji} ok`)).toBe(false);
    expect(HiddenCharacters.reveal(emoji)).toBe(emoji);
  });

  it('still finds a joiner or tags that do not sit inside an emoji', () => {
    expect(HiddenCharacters.reveal(`a${at(0x200d)}b`)).toBe('a⟨U+200D⟩b');
    expect(HiddenCharacters.contains(`${at(0x1f600, 0x200d)} x`)).toBe(true);
    expect(HiddenCharacters.contains(`x${at(0xe0067)}`)).toBe(true);
  });
});
