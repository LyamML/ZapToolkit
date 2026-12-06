import { JSON_LIMITS } from './JsonLimits';
import { escapeJson, unescapeJson } from './JsonEscaper';

describe('escape and unescape', () => {
  const text = '{"a": 1,\n  "b": "c\\"d"}';

  it('turns the text into one JSON string, spaces kept', () => {
    expect(escapeJson('{"a": 1}')).toBe(String.raw`"{\"a\": 1}"`);
  });

  it('goes back and forth without a change', () => {
    expect(unescapeJson(escapeJson(text))).toBe(text);
  });

  it('accepts the escaped text without its quotes', () => {
    expect(unescapeJson(String.raw`{\"a\": 1}`)).toBe('{"a": 1}');
    expect(unescapeJson(`  ${String.raw`"{\"a\": 1}"`}\n`)).toBe('{"a": 1}');
  });

  it('refuses a text that is not an escaped string', () => {
    expect(() => unescapeJson('"a" "b"')).toThrow(expect.objectContaining({ code: 'not-escaped' }));
    expect(() => unescapeJson(String.raw`bad \q escape`)).toThrow(
      expect.objectContaining({ code: 'not-escaped' }),
    );
  });

  it('refuses an escaped text over the size limit, and a result over it', () => {
    const big = 'a'.repeat(JSON_LIMITS.maxBytes + 1);

    expect(() => unescapeJson(big)).toThrow(expect.objectContaining({ code: 'too-large' }));
    expect(() => escapeJson('"'.repeat(JSON_LIMITS.maxBytes / 2 + 1))).toThrow(
      expect.objectContaining({ code: 'too-large' }),
    );
  });
});
