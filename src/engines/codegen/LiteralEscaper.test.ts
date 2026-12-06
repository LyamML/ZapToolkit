import { asciiJson, escapeLiteral, goJsonTag, quote, type LiteralLanguage } from './LiteralEscaper';

const LANGUAGES: readonly LiteralLanguage[] = [
  'java',
  'kotlin',
  'csharp',
  'python',
  'go',
  'typescript',
];

/** Characters that may never reach generated code as they are (spec § 5). */
const HIDDEN =
  // eslint-disable-next-line no-control-regex -- the test looks for control characters.
  /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/;

describe('escapeLiteral', () => {
  it('keeps printable ASCII', () => {
    for (const language of LANGUAGES) {
      expect(escapeLiteral('released_on 1-2', language)).toBe('released_on 1-2');
    }
  });

  it('escapes quotes, backslashes and line breaks', () => {
    expect(quote('a"b\\c\nd\re\tf', 'java')).toBe('"a\\"b\\\\c\\nd\\re\\tf"');
  });

  it('escapes $ in Kotlin only', () => {
    expect(escapeLiteral('${x}', 'kotlin')).toBe('\\${x}');
    expect(escapeLiteral('${x}', 'typescript')).toBe('${x}');
  });

  it('writes invisible, bidi and non-ASCII characters as escapes', () => {
    expect(escapeLiteral('\u00e9\u202e\u2066\u200b\u2028\ufeff', 'java')).toBe(
      '\\u00e9\\u202e\\u2066\\u200b\\u2028\\ufeff',
    );
  });

  it('writes a character beyond U+FFFF in the form of each language', () => {
    const smile = '\ud83d\ude00';
    expect(escapeLiteral(smile, 'java')).toBe('\\ud83d\\ude00');
    expect(escapeLiteral(smile, 'csharp')).toBe('\\ud83d\\ude00');
    expect(escapeLiteral(smile, 'python')).toBe('\\U0001f600');
    expect(escapeLiteral(smile, 'go')).toBe('\\U0001f600');
  });

  it('replaces half a surrogate pair in Go, which cannot write it', () => {
    expect(escapeLiteral('\ud800', 'go')).toBe('\\ufffd');
    expect(escapeLiteral('\ud800', 'java')).toBe('\\ud800');
  });

  it('never lets a hostile key out of its literal', () => {
    const hostile = 'a"); static { System.exit(1); } /*\n*/ \u2028\u202e\u2066\u200b`${b}\\';
    for (const language of LANGUAGES) {
      const inside = escapeLiteral(hostile, language);
      expect(inside).not.toMatch(HIDDEN);
      expect(inside).not.toMatch(/(?<!\\)"/);
      expect(inside).toMatch(/^[\x20-\x7e]*$/);
    }
  });
});

describe('goJsonTag', () => {
  it('writes the json tag of a field', () => {
    expect(goJsonTag('released_on', false)).toBe('`json:"released_on"`');
    expect(goJsonTag('aliases', true)).toBe('`json:"aliases,omitempty"`');
  });

  it('keeps a backquote from closing the raw string', () => {
    expect(goJsonTag('a`b"c', false)).toBe('`json:"a\\u0060b\\"c"`');
  });
});

describe('asciiJson', () => {
  it('escapes what is not printable ASCII and keeps line breaks', () => {
    expect(asciiJson('{\n  "\u00e9\u202e": 1\n}')).toBe('{\n  "\\u00e9\\u202e": 1\n}');
    expect(JSON.parse(asciiJson(JSON.stringify({ '\u00e9\u2028': 1 })))).toEqual({
      '\u00e9\u2028': 1,
    });
  });
});
