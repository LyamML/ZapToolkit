import { highlightLines } from './JsonHighlighter';

describe('highlightLines', () => {
  it('colours keys, strings, numbers, literals and punctuation', () => {
    expect(highlightLines('  "a": ["x", -1.5e3, true, null]')).toEqual([
      [
        { kind: 'plain', text: '  ' },
        { kind: 'key', text: '"a"' },
        { kind: 'punct', text: ':' },
        { kind: 'plain', text: ' ' },
        { kind: 'punct', text: '[' },
        { kind: 'string', text: '"x"' },
        { kind: 'punct', text: ',' },
        { kind: 'plain', text: ' ' },
        { kind: 'number', text: '-1.5e3' },
        { kind: 'punct', text: ',' },
        { kind: 'plain', text: ' ' },
        { kind: 'literal', text: 'true' },
        { kind: 'punct', text: ',' },
        { kind: 'plain', text: ' ' },
        { kind: 'literal', text: 'null' },
        { kind: 'punct', text: ']' },
      ],
    ]);
  });

  it('gives one list per line, an empty one for an empty line', () => {
    expect(highlightLines('{\n\n}')).toEqual([
      [{ kind: 'punct', text: '{' }],
      [],
      [{ kind: 'punct', text: '}' }],
    ]);
  });

  it('keeps escaped quotes inside strings and ends an open string at the line end', () => {
    expect(highlightLines(String.raw`"a\"b" "open`)).toEqual([
      [
        { kind: 'string', text: String.raw`"a\"b"` },
        { kind: 'plain', text: ' ' },
        { kind: 'string', text: '"open' },
      ],
    ]);
  });

  it('leaves words and HTML as plain text', () => {
    expect(highlightLines("<img onerror=x> nullish 'q'")).toEqual([
      [{ kind: 'plain', text: "<img onerror=x> nullish 'q'" }],
    ]);
  });
});
