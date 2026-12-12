import { describe, expect, it } from 'vitest';

import { LinearUnit, type Unit } from './Unit';
import { UnitCatalog, type CategoryId } from './UnitCatalog';
import { UnitConverter, type Conversion, type Formula } from './UnitConverter';

function unit(category: CategoryId, id: string): Unit {
  const found = UnitCatalog.unit(category, id);
  if (found === undefined) throw new Error(`No unit ${id}`);
  return found;
}

function convert(value: number, category: CategoryId, from: string, to: string): Conversion {
  return UnitConverter.convert(value, unit(category, from), unit(category, to));
}

function valueOf(conversion: Conversion): number {
  if (!conversion.ok) throw new Error(conversion.error);
  return conversion.value;
}

function hasOffset(formula: Formula): boolean {
  return 'offset' in formula && formula.offset !== 0;
}

/** Equal once written with 12 significant digits (spec 4, precision). */
function same12(actual: number, expected: number): void {
  expect(actual.toPrecision(12)).toBe(expected.toPrecision(12));
}

describe('UnitConverter', () => {
  it.each([
    [1, 'length', 'mi', 'km', 1.609344],
    [1, 'length', 'in', 'cm', 2.54],
    [1, 'mass', 'lb', 'kg', 0.45359237],
    [72, 'temperature', 'f', 'c', 22.2222222222],
    [500, 'data', 'gb', 'gib', 465.661287308],
    [60, 'speed', 'mph', 'kmh', 96.56064],
    [1, 'pressure', 'bar', 'psi', 14.503773773],
    [6, 'fuel', 'l100km', 'mpg-us', 39.2024305556],
    [1000, 'area', 'ft2', 'm2', 92.90304],
    [1, 'volume', 'gal-us', 'l', 3.785411784],
    [1, 'time', 'day', 'h', 24],
    [1, 'energy', 'kcal', 'kj', 4.184],
    [90, 'angle', 'deg', 'rad', 1.57079632679],
  ] as const)('converts %d %s from %s to %s (nominal)', (value, category, from, to, expected) => {
    same12(valueOf(convert(value, category, from, to)), expected);
  });

  it('converts the other temperatures through the kelvin', () => {
    expect(valueOf(convert(32, 'temperature', 'f', 'c'))).toBe(0);
    expect(valueOf(convert(-40, 'temperature', 'c', 'f'))).toBe(-40);
    expect(valueOf(convert(-273.15, 'temperature', 'c', 'k'))).toBe(0);
    same12(valueOf(convert(100, 'temperature', 'c', 'r')), 671.67);
    same12(valueOf(convert(491.67, 'temperature', 'r', 'c')), 0);
    same12(valueOf(convert(0, 'temperature', 'k', 'f')), -459.67);
  });

  it('converts a fuel economy both ways through the inverse', () => {
    same12(valueOf(convert(235.214583333333 / 6, 'fuel', 'mpg-us', 'l100km')), 6);
    same12(valueOf(convert(5, 'fuel', 'l100km', 'kml')), 20);
    same12(valueOf(convert(6, 'fuel', 'l100km', 'l100km')), 6);
    same12(valueOf(convert(30, 'fuel', 'mpg-uk', 'mpg-us')), 24.9802255389);
  });

  it('gives back the value it started from, for every pair of every category (round trip)', () => {
    // Spec 4: measured on the exact value (double precision), not on the value shown.
    for (const category of UnitCatalog.categories) {
      const units = UnitCatalog.unitsOf(category.id);
      for (const from of units) {
        for (const to of units) {
          for (const value of [1, 0.1, 123456.789, 1e-5, 1e20]) {
            // 1e-5 K is 273.14999 °C: a double keeps only about nine digits of the 1e-5 once
            // the offset is added, so a pair with an offset is checked from 0.1 up.
            if (value === 1e-5 && hasOffset(UnitConverter.formula(from, to))) continue;
            const there = UnitConverter.convert(value, from, to);
            if (!there.ok) throw new Error(`${from.id} → ${to.id}: ${there.error}`);
            same12(valueOf(UnitConverter.convert(there.value, to, from)), value);
          }
        }
      }
    }
  });

  it('converts huge temperatures without overflowing on the way, and never into a false 0', () => {
    expect(convert(1e308, 'temperature', 'c', 'f')).toEqual({ ok: false, error: 'too-large' });
    same12(valueOf(convert(5e307, 'temperature', 'c', 'f')), 9e307);
    same12(valueOf(convert(1e308, 'temperature', 'r', 'c')), (1e308 / 9) * 5);
    same12(valueOf(convert(1.5e308, 'temperature', 'f', 'c')), (1.5e308 / 9) * 5);
    same12(valueOf(convert(1.5e308, 'temperature', 'f', 'k')), (1.5e308 / 9) * 5);
  });

  it('keeps a true result near the absolute zero, and only drops the rounding noise', () => {
    const kelvin = valueOf(convert(-273.149999999999, 'temperature', 'c', 'k'));
    expect(kelvin).toBeGreaterThan(0.9e-12);
    expect(kelvin).toBeLessThan(1.1e-12);
    expect(valueOf(convert(491.67, 'temperature', 'r', 'c'))).toBe(0);
    expect(valueOf(convert(273.15, 'temperature', 'k', 'c'))).toBe(0);
  });

  it('refuses a temperature below the absolute zero (E3)', () => {
    expect(convert(-300, 'temperature', 'c', 'k')).toEqual({
      ok: false,
      error: 'below-absolute-zero',
    });
    expect(convert(-1, 'temperature', 'k', 'c')).toEqual({
      ok: false,
      error: 'below-absolute-zero',
    });
    expect(convert(-500, 'temperature', 'f', 'c')).toEqual({
      ok: false,
      error: 'below-absolute-zero',
    });
    expect(convert(-1, 'temperature', 'r', 'k')).toEqual({
      ok: false,
      error: 'below-absolute-zero',
    });
    expect(convert(-459.67, 'temperature', 'f', 'k').ok).toBe(true);
  });

  it('allows negative values elsewhere (A8)', () => {
    same12(valueOf(convert(-2, 'length', 'm', 'cm')), -200);
  });

  it('refuses a fuel economy that is not above 0 (E6)', () => {
    expect(convert(0, 'fuel', 'l100km', 'mpg-us')).toEqual({ ok: false, error: 'not-positive' });
    expect(convert(-3, 'fuel', 'mpg-us', 'l100km')).toEqual({ ok: false, error: 'not-positive' });
    expect(convert(0, 'fuel', 'kml', 'mpg-us')).toEqual({ ok: false, error: 'not-positive' });
  });

  it('says when a result is too large or too small to be written (E4, E5)', () => {
    expect(convert(1e308, 'length', 'km', 'nm')).toEqual({ ok: false, error: 'too-large' });
    expect(convert(1e-320, 'length', 'nm', 'km')).toEqual({ ok: false, error: 'too-small' });
    expect(convert(0, 'length', 'nm', 'km')).toEqual({ ok: true, value: 0 });
  });

  it('writes the formula of a linear pair as a factor', () => {
    const formula = UnitConverter.formula(unit('length', 'mi'), unit('length', 'km'));
    expect(formula.kind).toBe('scale');
    if (formula.kind === 'scale') same12(formula.factor, 1.609344);
  });

  it.each([
    ['f', 'c', { kind: 'shift-scale', offset: -32, ratio: { num: 5, den: 9 } }],
    ['c', 'f', { kind: 'scale-shift', ratio: { num: 9, den: 5 }, offset: 32 }],
    ['c', 'k', { kind: 'shift', offset: 273.15 }],
    ['k', 'c', { kind: 'shift', offset: -273.15 }],
    ['f', 'k', { kind: 'shift-scale', offset: 459.67, ratio: { num: 5, den: 9 } }],
    ['k', 'f', { kind: 'scale-shift', ratio: { num: 9, den: 5 }, offset: -459.67 }],
    ['r', 'k', { kind: 'shift-scale', offset: 0, ratio: { num: 5, den: 9 } }],
    ['f', 'r', { kind: 'shift', offset: 459.67 }],
    ['c', 'r', { kind: 'shift-scale', offset: 273.15, ratio: { num: 9, den: 5 } }],
    ['r', 'c', { kind: 'scale-shift', ratio: { num: 5, den: 9 }, offset: -273.15 }],
  ] as const)('writes the simplest formula from %s to %s', (from, to, formula) => {
    expect(UnitConverter.formula(unit('temperature', from), unit('temperature', to))).toEqual(
      formula,
    );
  });

  it('writes the formula between L/100 km and mpg as a division', () => {
    const formula = UnitConverter.formula(unit('fuel', 'mpg-us'), unit('fuel', 'l100km'));
    expect(formula.kind).toBe('inverse');
    if (formula.kind === 'inverse') same12(formula.numerator, 235.214583333);
  });

  it('refuses to convert between units of different kinds', () => {
    expect(() => UnitConverter.formula(unit('temperature', 'c'), unit('length', 'm'))).toThrow(
      TypeError,
    );
  });

  it('refuses a unit built with a factor that is not a positive number', () => {
    const name = { en: 'x', fr: 'x' };
    expect(() => new LinearUnit('x', name, name, 0)).toThrow(RangeError);
    expect(() => new LinearUnit('x', name, name, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
