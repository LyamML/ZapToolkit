import { BIT_WIDTHS, BitWidth, bitLength, smallestWidth, twosComplementRows } from './BitWidth';

describe('BitWidth', () => {
  it('knows the range of a width, signed and unsigned', () => {
    expect(new BitWidth(8).range(true)).toEqual({ min: -128n, max: 127n });
    expect(new BitWidth(8).range(false)).toEqual({ min: 0n, max: 255n });
    expect(new BitWidth(64).range(true)).toEqual({
      min: -9223372036854775808n,
      max: 9223372036854775807n,
    });
    expect(new BitWidth(64).range(false).max).toBe(18446744073709551615n);
  });

  it('tells whether a value fits', () => {
    const byte = new BitWidth(8);
    expect(byte.fits(127n, true)).toBe(true);
    expect(byte.fits(128n, true)).toBe(false);
    expect(byte.fits(-128n, true)).toBe(true);
    expect(byte.fits(-129n, true)).toBe(false);
    expect(byte.fits(255n, false)).toBe(true);
    expect(byte.fits(256n, false)).toBe(false);
    expect(byte.fits(-1n, false)).toBe(false);
  });

  it('gives the bits of a value, most significant first: -1 is all ones', () => {
    expect(new BitWidth(8).bitsOf(5n, false)).toEqual([0, 0, 0, 0, 0, 1, 0, 1]);
    expect(new BitWidth(8).bitsOf(-1n, true)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(new BitWidth(8).bitsOf(-128n, true)).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(new BitWidth(16).bitsOf(-2n, true)?.join('')).toBe('1111111111111110');
  });

  it('gives no bits for a value that does not fit', () => {
    expect(new BitWidth(8).bitsOf(300n, false)).toBeUndefined();
    expect(new BitWidth(8).bitsOf(200n, true)).toBeUndefined();
  });

  it('reads a pattern as signed or unsigned', () => {
    expect(new BitWidth(8).read(0xffn, false)).toBe(255n);
    expect(new BitWidth(8).read(0xffn, true)).toBe(-1n);
    expect(new BitWidth(8).read(0x80n, true)).toBe(-128n);
    expect(new BitWidth(8).read(0x7fn, true)).toBe(127n);
    expect(new BitWidth(32).read(0xfffffffen, true)).toBe(-2n);
  });

  it('flips one bit, counted from the right, and reads the result', () => {
    const byte = new BitWidth(8);
    expect(byte.toggle(0n, 0, false)).toBe(1n);
    expect(byte.toggle(1n, 0, false)).toBe(0n);
    expect(byte.toggle(0n, 7, false)).toBe(128n);
    expect(byte.toggle(0n, 7, true)).toBe(-128n);
    expect(byte.toggle(-1n, 0, true)).toBe(-2n);
    expect(byte.toggle(-128n, 7, true)).toBe(0n);
    expect(new BitWidth(64).toggle(0n, 63, false)).toBe(2n ** 63n);
  });

  it('flips no bit outside the width, nor on a value that does not fit', () => {
    expect(new BitWidth(8).toggle(0n, 8, false)).toBeUndefined();
    expect(new BitWidth(8).toggle(0n, -1, false)).toBeUndefined();
    expect(new BitWidth(8).toggle(300n, 0, false)).toBeUndefined();
  });

  it('refuses a width that is not 8, 16, 32 or 64', () => {
    expect(() => new BitWidth(12 as 8)).toThrow(RangeError);
    expect(BIT_WIDTHS).toEqual([8, 16, 32, 64]);
  });
});

describe('bitLength', () => {
  it('counts the bits of the size of a number, whatever its sign', () => {
    expect(bitLength(0n)).toBe(0);
    expect(bitLength(1n)).toBe(1);
    expect(bitLength(255n)).toBe(8);
    expect(bitLength(256n)).toBe(9);
    expect(bitLength(-255n)).toBe(8);
    expect(bitLength(2n ** 100n)).toBe(101);
  });
});

describe('smallestWidth', () => {
  it('finds the narrowest width that holds the value', () => {
    expect(smallestWidth(100n, true)).toBe(8);
    expect(smallestWidth(200n, true)).toBe(16);
    expect(smallestWidth(200n, false)).toBe(8);
    expect(smallestWidth(-129n, true)).toBe(16);
    expect(smallestWidth(2n ** 40n, false)).toBe(64);
  });

  it('starts from the width given: a width never narrows by itself', () => {
    expect(smallestWidth(1n, true, 32)).toBe(32);
    expect(smallestWidth(1000n, true, 8)).toBe(16);
  });

  it('gives nothing when no width holds the value', () => {
    expect(smallestWidth(2n ** 64n, false)).toBeUndefined();
    expect(smallestWidth(-(2n ** 63n) - 1n, true)).toBeUndefined();
  });
});

describe('twosComplementRows', () => {
  it('shows a negative number in the four widths', () => {
    expect(twosComplementRows(-2n)).toEqual([
      { width: 8, status: 'signed', pattern: 0xfen },
      { width: 16, status: 'signed', pattern: 0xfffen },
      { width: 32, status: 'signed', pattern: 0xfffffffen },
      { width: 64, status: 'signed', pattern: 0xfffffffffffffffen },
    ]);
  });

  it('says when a positive number only fits unsigned, and when it does not fit', () => {
    expect(twosComplementRows(200n).map(({ status }) => status)).toEqual([
      'unsigned-only',
      'signed',
      'signed',
      'signed',
    ]);
    expect(twosComplementRows(2n ** 63n).map(({ status }) => status)).toEqual([
      'overflow',
      'overflow',
      'overflow',
      'unsigned-only',
    ]);
    expect(twosComplementRows(-(2n ** 70n)).every(({ status }) => status === 'overflow')).toBe(
      true,
    );
    expect(twosComplementRows(-(2n ** 70n))[0]?.pattern).toBeUndefined();
  });
});
