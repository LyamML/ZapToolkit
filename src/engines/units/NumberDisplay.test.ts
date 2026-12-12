import { describe, expect, it } from 'vitest';

import { NumberDisplay, superscript } from './NumberDisplay';
import { NumberReader } from './NumberReader';

const fr = new NumberDisplay('fr');
const en = new NumberDisplay('en');

describe('NumberDisplay', () => {
  it('shows 12 significant digits, grouped the way each language does', () => {
    expect(fr.display(1.609344)).toEqual({ kind: 'plain', text: '1,609344' });
    expect(en.display(1.609344)).toEqual({ kind: 'plain', text: '1.609344' });
    expect(fr.display(160934.4)).toEqual({ kind: 'plain', text: '160\u202f934,4' });
    expect(en.display(160934.4)).toEqual({ kind: 'plain', text: '160,934.4' });
    expect(fr.display(200 / 9)).toEqual({ kind: 'plain', text: '22,2222222222' });
    expect(fr.display(0)).toEqual({ kind: 'plain', text: '0' });
  });

  it('writes a negative number with a true minus sign', () => {
    expect(fr.display(-40)).toEqual({ kind: 'plain', text: '\u221240' });
    expect(en.display(-1.5)).toEqual({ kind: 'plain', text: '\u22121.5' });
  });

  it('writes very large and very small numbers as powers of ten (A7)', () => {
    expect(fr.display(6.21371192237334e26)).toEqual({
      kind: 'scientific',
      mantissa: '6,21371192237',
      exponent: 26,
    });
    expect(en.display(6.21371192237334e26)).toEqual({
      kind: 'scientific',
      mantissa: '6.21371192237',
      exponent: 26,
    });
    expect(fr.display(1e15)).toEqual({ kind: 'scientific', mantissa: '1', exponent: 15 });
    expect(fr.display(-1.5e-9)).toEqual({
      kind: 'scientific',
      mantissa: '\u22121,5',
      exponent: -9,
    });
    expect(fr.display(999_999_999_999_999).kind).toBe('scientific');
    expect(fr.display(0.000001)).toEqual({ kind: 'plain', text: '0,000001' });
  });

  it('copies the number without grouping or unit, with the decimal sign of the language', () => {
    expect(fr.copy(1609.344)).toBe('1609,344');
    expect(en.copy(1609.344)).toBe('1609.344');
    expect(fr.copy(-40.5)).toBe('-40,5');
    expect(fr.copy(6.21371192237334e26)).toBe('6,21371192237E26');
    expect(en.copy(-1.5e-9)).toBe('-1.5E-9');
  });

  it('fills a field with a text the reader reads back', () => {
    for (const value of [1609.344, -40.5, 6.21371192237334e26, 1.5e-9, -2.5e20, 0]) {
      for (const display of [fr, en]) {
        const read = NumberReader.read(display.field(value));
        expect(read.ok && read.value.toPrecision(12)).toBe(value.toPrecision(12));
      }
    }
    expect(fr.field(6.21371192237334e26)).toBe('6,21371192237 \u00d7 10\u00b2\u2076');
    expect(fr.field(1609.344)).toBe('1609,344');
  });

  it('writes exponents in superscript digits', () => {
    expect(superscript(26)).toBe('\u00b2\u2076');
    expect(superscript(-9)).toBe('\u207b\u2079');
    expect(superscript(10)).toBe('\u00b9\u2070');
  });
});
