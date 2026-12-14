import { describe, expect, it } from 'vitest';

import { MAX_INPUT_LENGTH, NumberReader } from './NumberReader';
import { timeLimit } from '../../test-timing';

function valueOf(text: string): number | string {
  const read = NumberReader.read(text);
  return read.ok ? read.value : read.error;
}

describe('NumberReader', () => {
  it.each([
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['1 234,5', 1234.5],
    ['1\u00a0234,5', 1234.5],
    ['1\u202f234,5', 1234.5],
    ['1.234,5', 1234.5],
    ['1,234.5', 1234.5],
    ['1\u2019234.5', 1234.5],
    ["1'234.5", 1234.5],
    ['1\u2007234,5', 1234.5],
    ['1 234 567,5', 1234567.5],
    ['1 234.567,5', 1234567.5],
    ['1.234.567', 1234567],
    ['1,234,567', 1234567],
    ['\u221240', -40],
    ['-40', -40],
    ['+3', 3],
    ['1,5e3', 1500],
    ['1,5E-9', 1.5e-9],
    ['1e30', 1e30],
    ['1e+3', 1000],
    ['1e\u22123', 0.001],
    [',5', 0.5],
    ['5.', 5],
    ['  12  ', 12],
    ['-0', 0],
    ['6,21371192237 \u00d7 10\u00b2\u2076', 6.21371192237e26],
    ['1,5 \u00d7 10\u207b\u2079', 1.5e-9],
    ['2 x 10^3', 2000],
    ['2*10\u207a\u00b3', 2000],
  ])('reads %j as %d', (text, expected) => {
    expect(valueOf(text)).toBe(expected);
  });

  it.each([
    '1,2,3',
    '12,,5',
    '1.23.4',
    '1.2.3,4,5',
    'e5',
    'abc',
    '--1',
    '-',
    '.',
    ',123,456',
    '1,234.5,6',
    '1.234,5.6',
    '1e',
    '1e+',
    '1e3e4',
    '1 × 10',
    '1 × 10\u207b',
    '1 × 10ab',
    '1 × 2',
    '1 ×',
    '<img src=x onerror=alert(1)>',
    '2+3',
    '1 5',
    '12 34 5',
    "1'5",
    '1\u20075',
    '1 2345',
    '0,000.5',
    '0.000,5',
    '0 500',
    '1,5 3',
    '1e5 0',
    '1_000',
  ])('refuses %j as not a number', (text) => {
    expect(valueOf(text)).toBe('not-a-number');
  });

  it('says when nothing is typed (A9)', () => {
    expect(valueOf('')).toBe('empty');
    expect(valueOf('   ')).toBe('empty');
  });

  it('says when a number is too large to be read', () => {
    expect(valueOf('1e400')).toBe('too-large');
    expect(valueOf('-1e400')).toBe('too-large');
  });

  it('says when a number is too small to be read, and still reads a true zero', () => {
    expect(valueOf('1e-400')).toBe('too-small');
    expect(valueOf('-0,5e-400')).toBe('too-small');
    expect(valueOf('0e-400')).toBe(0);
    expect(valueOf('0,000')).toBe(0);
  });

  it('refuses a text longer than the field (E2)', () => {
    expect(valueOf('1'.repeat(MAX_INPUT_LENGTH))).toBe(Number('1'.repeat(MAX_INPUT_LENGTH)));
    expect(valueOf('1'.repeat(MAX_INPUT_LENGTH + 1))).toBe('not-a-number');
  });

  it('tells how the number was written, to show what it read when there is a doubt', () => {
    const notation = (text: string): unknown => {
      const read = NumberReader.read(text);
      return read.ok ? read.notation : undefined;
    };
    expect(notation('1,5')).toEqual({ grouped: false, decimal: ',', ambiguous: false });
    expect(notation('12')).toEqual({ grouped: false, decimal: undefined, ambiguous: false });
    expect(notation('1 234')).toEqual({ grouped: true, decimal: undefined, ambiguous: false });
    expect(notation('1.234,5')).toEqual({ grouped: true, decimal: ',', ambiguous: false });
    expect(notation('1,234')).toEqual({ grouped: false, decimal: ',', ambiguous: true });
    expect(notation('0.125')).toEqual({ grouped: false, decimal: '.', ambiguous: false });
    expect(notation('1234.567')).toEqual({ grouped: false, decimal: '.', ambiguous: false });
    expect(notation('1 ')).toEqual({ grouped: false, decimal: undefined, ambiguous: false });
  });

  it('reads 64 tricky characters in well under a millisecond, and never throws (DoS, fuzz)', () => {
    const tricky = '1,'.repeat(31) + 'e1';
    const start = performance.now();
    for (let round = 0; round < 100; round += 1) NumberReader.read(tricky);
    expect((performance.now() - start) / 100).toBeLessThan(timeLimit(1));

    const alphabet = "0123456789,.-+\u2212eE ×x^⁻²³\u202f'’a";
    let seed = 42;
    const random = (): number => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    for (let round = 0; round < 10_000; round += 1) {
      let text = '';
      const length = Math.floor(random() * 20);
      for (let at = 0; at < length; at += 1)
        text += alphabet.charAt(Math.floor(random() * alphabet.length));
      const read = NumberReader.read(text);
      if (read.ok) expect(Number.isFinite(read.value)).toBe(true);
    }
  });
});
