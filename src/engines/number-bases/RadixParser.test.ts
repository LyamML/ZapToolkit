import { MAX_DIGITS, RadixParser, type ParseResult } from './RadixParser';

function valueOf(result: ParseResult): bigint {
  if (!result.ok) throw new Error(`expected a value, got ${result.error.code}`);
  return result.value;
}

describe('RadixParser', () => {
  it('reads a number in its base', () => {
    expect(valueOf(new RadixParser(10).parse('255'))).toBe(255n);
    expect(valueOf(new RadixParser(2).parse('11111111'))).toBe(255n);
    expect(valueOf(new RadixParser(8).parse('377'))).toBe(255n);
    expect(valueOf(new RadixParser(16).parse('ff'))).toBe(255n);
    expect(valueOf(new RadixParser(36).parse('zz'))).toBe(1295n);
    expect(valueOf(new RadixParser(3).parse('2101'))).toBe(64n);
  });

  it('reads digits in either case', () => {
    expect(valueOf(new RadixParser(16).parse('DeadBeef'))).toBe(0xdeadbeefn);
  });

  it('names the first digit the base does not have, and where it stands', () => {
    expect(new RadixParser(2).parse('1012')).toEqual({
      ok: false,
      error: { code: 'invalid-digit', char: '2', index: 3, base: 2 },
    });
    expect(new RadixParser(16).parse('FFG')).toEqual({
      ok: false,
      error: { code: 'invalid-digit', char: 'G', index: 2, base: 16 },
    });
    expect(new RadixParser(10).parse('12é')).toEqual({
      ok: false,
      error: { code: 'invalid-digit', char: 'é', index: 2, base: 10 },
    });
  });

  it('skips underscores and spaces, but counts them in the position of a mistake', () => {
    expect(valueOf(new RadixParser(2).parse('1111_0000'))).toBe(240n);
    expect(valueOf(new RadixParser(10).parse(' 1 000 000 '))).toBe(1_000_000n);
    expect(valueOf(new RadixParser(10).parse('1\u00a0000\u202f000'))).toBe(1_000_000n);
    expect(new RadixParser(2).parse('1111 0002')).toEqual({
      ok: false,
      error: { code: 'invalid-digit', char: '2', index: 8, base: 2 },
    });
  });

  it('reads a sign, with the minus of typography too', () => {
    expect(valueOf(new RadixParser(10).parse('-42'))).toBe(-42n);
    expect(valueOf(new RadixParser(10).parse('+42'))).toBe(42n);
    expect(valueOf(new RadixParser(16).parse('\u2212ff'))).toBe(-255n);
    expect(valueOf(new RadixParser(10).parse('-0'))).toBe(0n);
    expect(valueOf(new RadixParser(10).parse('- 1 000'))).toBe(-1000n);
  });

  it('only takes a sign at the start', () => {
    expect(new RadixParser(10).parse('1-2')).toEqual({
      ok: false,
      error: { code: 'invalid-digit', char: '-', index: 1, base: 10 },
    });
  });

  it('follows the prefixes 0x, 0b and 0o, in either case, after the sign', () => {
    expect(valueOf(new RadixParser(16).parse('0xFF'))).toBe(255n);
    expect(valueOf(new RadixParser(16).parse('0XFF'))).toBe(255n);
    expect(valueOf(new RadixParser(2).parse('0b1010'))).toBe(10n);
    expect(valueOf(new RadixParser(8).parse('0o17'))).toBe(15n);
    expect(valueOf(new RadixParser(16).parse('-0xFF'))).toBe(-255n);
    expect(valueOf(new RadixParser(16).parse('0x_dead_beef'))).toBe(0xdeadbeefn);
  });

  it('follows the prefix of another base when its letter is not a digit of this one', () => {
    expect(new RadixParser(10).parse('0xFF')).toEqual({ ok: true, value: 255n, base: 16 });
    expect(new RadixParser(2).parse('0o17')).toEqual({ ok: true, value: 15n, base: 8 });
    expect(new RadixParser(8).parse('0b11')).toEqual({ ok: true, value: 3n, base: 2 });
    expect(new RadixParser(10).parse('0b101')).toEqual({ ok: true, value: 5n, base: 2 });
  });

  it('reads 0b as digits where b is a digit: 0b1 in hexadecimal is 0xB1', () => {
    expect(new RadixParser(16).parse('0b1')).toEqual({ ok: true, value: 0xb1n, base: 16 });
    expect(new RadixParser(36).parse('0x1')).toEqual({ ok: true, value: 1189n, base: 36 });
  });

  it('reports the digit that a prefix made invalid in the base the prefix chose', () => {
    expect(new RadixParser(10).parse('0b102')).toEqual({
      ok: false,
      error: { code: 'invalid-digit', char: '2', index: 4, base: 2 },
    });
  });

  it('refuses a text with no digit at all', () => {
    for (const text of ['-', '0x', '-0x', ' _ ', '+ ']) {
      expect(new RadixParser(16).parse(text), text).toEqual({
        ok: false,
        error: { code: 'no-digits' },
      });
    }
  });

  it('says a point or a comma is a fraction: only whole numbers are read', () => {
    expect(new RadixParser(10).parse('3.14')).toEqual({
      ok: false,
      error: { code: 'fraction', char: '.', index: 1 },
    });
    expect(new RadixParser(10).parse('1,5')).toEqual({
      ok: false,
      error: { code: 'fraction', char: ',', index: 1 },
    });
  });

  it('reads a number of any size', () => {
    const digits = '9'.repeat(500);
    expect(valueOf(new RadixParser(10).parse(digits))).toBe(10n ** 500n - 1n);
    expect(valueOf(new RadixParser(36).parse('z'.repeat(100)))).toBe(36n ** 100n - 1n);
    expect(valueOf(new RadixParser(7).parse('6'.repeat(200)))).toBe(7n ** 200n - 1n);
  });

  it('refuses more digits than it can convert instantly', () => {
    expect(new RadixParser(10).parse('1'.repeat(MAX_DIGITS + 1))).toEqual({
      ok: false,
      error: { code: 'too-long', max: MAX_DIGITS },
    });
    expect(new RadixParser(10).parse('1'.repeat(MAX_DIGITS)).ok).toBe(true);
    // Separators do not count: they are not digits.
    expect(new RadixParser(2).parse('1_'.repeat(MAX_DIGITS)).ok).toBe(true);
  });

  it('refuses a base outside 2 to 36', () => {
    for (const base of [1, 37, 0, 2.5, Number.NaN]) {
      expect(() => new RadixParser(base), String(base)).toThrow(RangeError);
    }
  });
});
