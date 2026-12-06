import { escapeLiteral, goJsonTag, quote, safeJson, type LiteralLanguage } from './LiteralEscaper';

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

  it('writes invisible, bidi and control characters as escapes', () => {
    expect(escapeLiteral('\u202e\u2066\u200b\u2028\ufeff\u00a0\u3164\u0007', 'java')).toBe(
      '\\u202e\\u2066\\u200b\\u2028\\ufeff\\u00a0\\u3164\\u0007',
    );
  });

  it('keeps accents and other visible letters readable (as before lot 1)', () => {
    for (const language of LANGUAGES) {
      expect(escapeLiteral('donn\u00e9es \u65e5\u672c', language)).toBe(
        'donn\u00e9es \u65e5\u672c',
      );
    }
  });

  it('keeps a visible character beyond U+FFFF, and escapes an invisible one', () => {
    const smile = '\ud83d\ude00';
    expect(escapeLiteral(smile, 'java')).toBe(smile);
    const tag = '\udb40\udc41';
    expect(escapeLiteral(tag, 'java')).toBe('\\udb40\\udc41');
    expect(escapeLiteral(tag, 'csharp')).toBe('\\udb40\\udc41');
    expect(escapeLiteral(tag, 'python')).toBe('\\U000e0041');
    expect(escapeLiteral(tag, 'go')).toBe('\\U000e0041');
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
    expect(goJsonTag('donn\u00e9es', false)).toBe('`json:"donn\u00e9es"`');
    expect(goJsonTag('a-b.c:d', false)).toBe('`json:"a-b.c:d"`');
  });

  it('writes the key "-" with a comma, which keeps it from meaning "ignore"', () => {
    expect(goJsonTag('-', false)).toBe('`json:"-,"`');
    expect(goJsonTag('-', true)).toBe('`json:"-,omitempty"`');
  });

  it('gives up on a key encoding/json cannot read from a tag', () => {
    for (const key of [
      '',
      'a,b',
      'a"b',
      'a\\b',
      "a'b",
      'a`b',
      'a\nb',
      'a\u0007b',
      'a\u202eb',
      'a\u3164b',
    ]) {
      expect(goJsonTag(key, false)).toBeUndefined();
    }
  });

  it('only writes tags that reflect.StructTag and encoding/json read back as the key', () => {
    const keys = [
      'id',
      '-',
      'donn\u00e9es',
      'a b',
      '!#$%&()*+-./:;<=>?@[]^_{|}~',
      '\ud83d\ude00',
      'x1',
    ];
    for (const key of keys) {
      for (const omitEmpty of [false, true]) {
        const tag = goJsonTag(key, omitEmpty);
        if (tag === undefined) continue;
        const value = lookupTag(tag.slice(1, -1), 'json');
        expect(value).toBeDefined();
        const [name = '', ...flags] = (value ?? '').split(',');
        if (key === '-') {
          expect(name).toBe('-');
          expect(flags.length).toBeGreaterThan(0);
        } else {
          expect(isValidTag(name)).toBe(true);
          expect(name).toBe(key);
        }
        expect(flags.includes('omitempty')).toBe(omitEmpty);
      }
    }
  });
});

/** Go's `reflect.StructTag.Lookup`, as written in reflect/type.go. */
function lookupTag(tag: string, key: string): string | undefined {
  let rest = tag;
  while (rest !== '') {
    rest = rest.replace(/^ +/, '');
    // eslint-disable-next-line no-control-regex -- the syntax of a Go struct tag.
    const name = /^[^\x00-\x20:"\x7f]+/.exec(rest)?.[0];
    if (name === undefined || rest[name.length] !== ':' || rest[name.length + 1] !== '"') {
      return undefined;
    }
    rest = rest.slice(name.length + 1);
    let end = 1;
    while (end < rest.length && rest[end] !== '"') end += rest[end] === '\\' ? 2 : 1;
    if (end >= rest.length) return undefined;
    const quoted = rest.slice(0, end + 1);
    rest = rest.slice(end + 1);
    if (name === key) return JSON.parse(quoted) as string;
  }
  return undefined;
}

/** `isValidTag` of encoding/json/encode.go. */
function isValidTag(name: string): boolean {
  if (name === '') return false;
  for (const char of name) {
    if ('!#$%&()*+-./:;<=>?@[]^_{|}~ '.includes(char)) continue;
    if (!/^[\p{L}\p{Nd}]$/u.test(char)) return false;
  }
  return true;
}

describe('safeJson', () => {
  it('escapes invisible and bidi characters, keeps accents and line breaks', () => {
    expect(safeJson('{\n  "donn\u00e9es\u202e": 1\n}')).toBe('{\n  "donn\u00e9es\\u202e": 1\n}');
    expect(JSON.parse(safeJson(JSON.stringify({ 'donn\u00e9es\u2028': 1 })))).toEqual({
      'donn\u00e9es\u2028': 1,
    });
  });
});
