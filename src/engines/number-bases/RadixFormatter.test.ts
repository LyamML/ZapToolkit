import { DEFAULT_FORMAT, RadixFormatter, type FormatOptions } from './RadixFormatter';

function format(
  value: bigint,
  base: number,
  options: Partial<FormatOptions> = {},
  minDigits?: number,
): string {
  return new RadixFormatter({ ...DEFAULT_FORMAT, ...options }).format(value, base, minDigits);
}

describe('RadixFormatter', () => {
  it('writes a number in a base, in capitals by default', () => {
    expect(format(255n, 2)).toBe('11111111');
    expect(format(255n, 8)).toBe('377');
    expect(format(255n, 10)).toBe('255');
    expect(format(255n, 16)).toBe('FF');
    expect(format(1295n, 36)).toBe('ZZ');
    expect(format(64n, 3)).toBe('2101');
    expect(format(0n, 16)).toBe('0');
  });

  it('writes letters in lowercase when asked', () => {
    expect(format(0xdeadbeefn, 16, { uppercase: false })).toBe('deadbeef');
  });

  it('writes a negative number with a minus before everything', () => {
    expect(format(-255n, 16)).toBe('-FF');
    expect(format(-255n, 16, { prefix: true })).toBe('-0xFF');
  });

  it('adds the prefix of binary, octal and hexadecimal, never to another base', () => {
    expect(format(10n, 2, { prefix: true })).toBe('0b1010');
    expect(format(15n, 8, { prefix: true })).toBe('0o17');
    expect(format(255n, 16, { prefix: true })).toBe('0xFF');
    expect(format(10n, 10, { prefix: true })).toBe('10');
    expect(format(10n, 36, { prefix: true })).toBe('A');
  });

  it('groups digits from the right, by 3 for decimal and octal', () => {
    expect(format(1234567n, 10, { grouping: 'standard' })).toBe('1 234 567');
    expect(format(1234567n, 10, { grouping: 'standard', separator: 'underscore' })).toBe(
      '1_234_567',
    );
    expect(format(0o1234567n, 8, { grouping: 'standard' })).toBe('1 234 567');
    expect(format(-1000n, 10, { grouping: 'standard' })).toBe('-1 000');
    expect(format(100n, 10, { grouping: 'standard' })).toBe('100');
  });

  it('groups binary and hexadecimal in whole groups, padded with zeros on the left', () => {
    expect(format(0b101101n, 2, { grouping: 'standard' })).toBe('0010 1101');
    expect(format(0b101101n, 2, { grouping: 'bytes' })).toBe('00101101');
    expect(format(0b1_0010_1101n, 2, { grouping: 'standard' })).toBe('0001 0010 1101');
    expect(format(0b1_0010_1101n, 2, { grouping: 'bytes' })).toBe('00000001 00101101');
    expect(format(0xdeadbeefn, 16, { grouping: 'standard' })).toBe('DEAD BEEF');
    expect(format(0xdeadbeefn, 16, { grouping: 'bytes' })).toBe('DE AD BE EF');
    expect(format(0x1fffn, 16, { grouping: 'standard' })).toBe('1FFF');
    expect(format(0x12345n, 16, { grouping: 'standard' })).toBe('0001 2345');
    expect(format(0n, 2, { grouping: 'standard' })).toBe('0000');
  });

  it('puts the prefix before the groups', () => {
    expect(
      format(0xdeadbeefn, 16, { grouping: 'standard', prefix: true, separator: 'underscore' }),
    ).toBe('0xDEAD_BEEF');
    expect(format(-5n, 2, { grouping: 'standard', prefix: true })).toBe('-0b0101');
  });

  it('groups other bases by 4', () => {
    expect(format(36n ** 6n, 36, { grouping: 'standard' })).toBe('100 0000');
  });

  it('fills a number with zeros on the left to a number of digits, for the bits of a width', () => {
    expect(format(0xfen, 2, {}, 8)).toBe('11111110');
    expect(format(1n, 2, { grouping: 'standard' }, 8)).toBe('0000 0001');
    expect(format(0xfen, 16, {}, 4)).toBe('00FE');
    expect(format(0x1234n, 16, {}, 2)).toBe('1234');
    expect(format(-5n, 10, {}, 3)).toBe('-005');
  });

  it('writes a number of any size', () => {
    expect(format(2n ** 200n, 16)).toBe(`1${'0'.repeat(50)}`);
    expect(format(-(10n ** 100n), 10)).toBe(`-1${'0'.repeat(100)}`);
  });

  it('what it writes is read back by the parser, grouped, prefixed or not', async () => {
    const { RadixParser } = await import('./RadixParser');
    const options: Partial<FormatOptions>[] = [
      {},
      { grouping: 'standard', prefix: true },
      { grouping: 'bytes', separator: 'underscore', uppercase: false },
    ];
    for (const base of [2, 3, 8, 10, 16, 36]) {
      for (const value of [0n, 1n, -1n, 255n, -65536n, 2n ** 100n + 12345n]) {
        for (const option of options) {
          const text = format(value, base, option);
          expect(new RadixParser(base).parse(text), `${text} in base ${String(base)}`).toEqual({
            ok: true,
            value,
            base,
          });
        }
      }
    }
  });
});
