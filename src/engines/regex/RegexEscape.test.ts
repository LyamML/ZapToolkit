import { escapeRegex } from './RegexEscape';

describe('escapeRegex', () => {
  it('escapes the characters a pattern reads as syntax, and the slash', () => {
    expect(escapeRegex('1+1=2? (yes) [a] {b} ^$ .*| \\ /')).toBe(
      '1\\+1=2\\? \\(yes\\) \\[a\\] \\{b\\} \\^\\$ \\.\\*\\| \\\\ \\/',
    );
  });

  it('writes line breaks and tabs as escapes, so the pattern fits on one line', () => {
    expect(escapeRegex('a\tb\r\nc')).toBe('a\\tb\\r\\nc');
  });

  it('leaves letters, digits, accents and emoji as they are', () => {
    expect(escapeRegex('Café 42 😀 - , #')).toBe('Café 42 😀 - , #');
  });

  it.each(['', 'a.b*c', 'C:\\Users\\(x86)', '[{(|)}]', 'a\nb\t/c/', '😀+😀'])(
    'gives a pattern that matches %j exactly, with or without u and v',
    (text) => {
      for (const flags of ['', 'u', 'v']) {
        expect(new RegExp(`^${escapeRegex(text)}$`, flags).test(text), flags).toBe(true);
      }
    },
  );
});
