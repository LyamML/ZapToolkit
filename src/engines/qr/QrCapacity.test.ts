import { QrCapacity } from './QrCapacity';
import { QrError } from './QrError';

describe('QrCapacity', () => {
  it('holds the byte-mode capacity of version 40 for each level', () => {
    expect(QrCapacity.maxBytes('L')).toBe(2953);
    expect(QrCapacity.maxBytes('M')).toBe(2331);
    expect(QrCapacity.maxBytes('Q')).toBe(1663);
    expect(QrCapacity.maxBytes('H')).toBe(1273);
  });

  it('holds the capacity of any version', () => {
    expect(QrCapacity.maxBytes('L', 1)).toBe(17);
    expect(QrCapacity.maxBytes('H', 1)).toBe(7);
    expect(QrCapacity.maxBytes('M', 10)).toBe(213);
  });

  it('refuses a version outside 1 to 40', () => {
    expect(() => QrCapacity.maxBytes('M', 0)).toThrow(RangeError);
    expect(() => QrCapacity.maxBytes('M', 41)).toThrow(RangeError);
    expect(() => QrCapacity.maxBytes('M', 2.5)).toThrow(RangeError);
  });

  it('finds the smallest version that holds a number of bytes', () => {
    expect(QrCapacity.smallestVersion(17, 'L')).toBe(1);
    expect(QrCapacity.smallestVersion(18, 'L')).toBe(2);
    expect(QrCapacity.smallestVersion(14, 'M')).toBe(1);
    expect(QrCapacity.smallestVersion(11, 'Q')).toBe(1);
    expect(QrCapacity.smallestVersion(7, 'H')).toBe(1);
    expect(QrCapacity.smallestVersion(119, 'H')).toBe(10);
    expect(QrCapacity.smallestVersion(1274, 'H')).toBeUndefined();
  });

  it('counts UTF-8 bytes, not characters', () => {
    expect(QrCapacity.byteLength('abc')).toBe(3);
    expect(QrCapacity.byteLength('é')).toBe(2);
    expect(QrCapacity.byteLength('😀')).toBe(4);
  });

  it('accepts text exactly at the limit and refuses one byte more, with the numbers', () => {
    expect(() => {
      QrCapacity.assertFits('a'.repeat(1273), 'H');
    }).not.toThrow();

    let caught: unknown;
    try {
      QrCapacity.assertFits('a'.repeat(1274), 'H');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(QrError);
    expect(caught).toMatchObject({ code: 'content-too-long', bytes: 1274, maxBytes: 1273 });
  });

  it('flags content beyond version 10 as dense (a remark, not an error)', () => {
    expect(QrCapacity.isDense('a'.repeat(213), 'M')).toBe(false);
    expect(QrCapacity.isDense('a'.repeat(214), 'M')).toBe(true);
  });
});
