import { describe, expect, it } from 'vitest';

import { UnitCatalog, type CategoryId } from './UnitCatalog';
import { UnitConverter } from './UnitConverter';

/** One unit's worth in the base unit of its category, as published (spec 7). */
const REFERENCE: readonly (readonly [CategoryId, string, number])[] = [
  // Length, metre. SI prefixes; NIST SP 811, B.8 (exact).
  ['length', 'nm', 1e-9],
  ['length', 'um', 1e-6],
  ['length', 'mm', 0.001],
  ['length', 'cm', 0.01],
  ['length', 'dm', 0.1],
  ['length', 'm', 1],
  ['length', 'km', 1000],
  ['length', 'in', 0.0254],
  ['length', 'ft', 0.3048],
  ['length', 'yd', 0.9144],
  ['length', 'mi', 1609.344],
  ['length', 'nmi', 1852],
  ['length', 'pt', 0.000352777777777778],
  ['length', 'px', 0.000264583333333333],
  // Area, square metre.
  ['area', 'mm2', 1e-6],
  ['area', 'cm2', 1e-4],
  ['area', 'm2', 1],
  ['area', 'a', 100],
  ['area', 'ha', 10000],
  ['area', 'km2', 1e6],
  ['area', 'in2', 0.00064516],
  ['area', 'ft2', 0.09290304],
  ['area', 'yd2', 0.83612736],
  ['area', 'ac', 4046.8564224],
  ['area', 'mi2', 2589988.110336],
  // Volume, litre.
  ['volume', 'ml', 0.001],
  ['volume', 'cl', 0.01],
  ['volume', 'dl', 0.1],
  ['volume', 'l', 1],
  ['volume', 'dm3', 1],
  ['volume', 'm3', 1000],
  ['volume', 'tsp', 0.00492892159375],
  ['volume', 'tbsp', 0.01478676478125],
  ['volume', 'floz', 0.0295735295625],
  ['volume', 'cup', 0.2365882365],
  ['volume', 'pint', 0.473176473],
  ['volume', 'qt', 0.946352946],
  ['volume', 'gal-us', 3.785411784],
  ['volume', 'gal-uk', 4.54609],
  ['volume', 'in3', 0.016387064],
  ['volume', 'ft3', 28.316846592],
  // Mass, kilogram.
  ['mass', 'mg', 1e-6],
  ['mass', 'g', 0.001],
  ['mass', 'kg', 1],
  ['mass', 'q', 100],
  ['mass', 't', 1000],
  ['mass', 'oz', 0.028349523125],
  ['mass', 'lb', 0.45359237],
  ['mass', 'st', 6.35029318],
  ['mass', 'ton-us', 907.18474],
  // Speed, metre per second.
  ['speed', 'ms', 1],
  ['speed', 'kmh', 0.277777777777778],
  ['speed', 'mph', 0.44704],
  ['speed', 'kn', 0.514444444444444],
  ['speed', 'fts', 0.3048],
  // Time, second.
  ['time', 'ns', 1e-9],
  ['time', 'us', 1e-6],
  ['time', 'msec', 0.001],
  ['time', 's', 1],
  ['time', 'min', 60],
  ['time', 'h', 3600],
  ['time', 'day', 86400],
  ['time', 'week', 604800],
  ['time', 'month', 2629746],
  ['time', 'year', 31556952],
  // Data, byte. IEC 80000-13.
  ['data', 'bit', 0.125],
  ['data', 'kbit', 125],
  ['data', 'mbit', 125000],
  ['data', 'gbit', 125000000],
  ['data', 'byte', 1],
  ['data', 'kb', 1000],
  ['data', 'mb', 1e6],
  ['data', 'gb', 1e9],
  ['data', 'tb', 1e12],
  ['data', 'kib', 1024],
  ['data', 'mib', 1048576],
  ['data', 'gib', 1073741824],
  ['data', 'tib', 1099511627776],
  // Pressure, pascal.
  ['pressure', 'pa', 1],
  ['pressure', 'hpa', 100],
  ['pressure', 'kpa', 1000],
  ['pressure', 'mbar', 100],
  ['pressure', 'bar', 100000],
  ['pressure', 'atm', 101325],
  ['pressure', 'psi', 6894.75729316836],
  ['pressure', 'mmhg', 133.322387415],
  // Energy, joule.
  ['energy', 'j', 1],
  ['energy', 'kj', 1000],
  ['energy', 'cal', 4.184],
  ['energy', 'kcal', 4184],
  ['energy', 'wh', 3600],
  ['energy', 'kwh', 3600000],
  ['energy', 'btu', 1055.05585262],
  // Angle, radian.
  ['angle', 'deg', 0.0174532925199433],
  ['angle', 'rad', 1],
  ['angle', 'grad', 0.015707963267949],
  ['angle', 'turn', 6.28318530717959],
  ['angle', 'arcmin', 0.000290888208665722],
  ['angle', 'arcsec', 0.00000484813681109536],
  // Fuel economy, kilometre per litre.
  ['fuel', 'kml', 1],
  ['fuel', 'l100km', 100],
  ['fuel', 'mpg-us', 0.425143707430272],
  ['fuel', 'mpg-uk', 0.354006189934647],
];

/** Kelvin for one degree of each scale (NIST SP 811, 4.2.1.1). */
const TEMPERATURES: readonly (readonly [string, number])[] = [
  ['c', 274.15],
  ['f', 255.927777777778],
  ['k', 1],
  ['r', 0.555555555555556],
];

/** The base unit of each category: its values are given in it. */
const BASE: Readonly<Record<CategoryId, string>> = {
  length: 'm',
  area: 'm2',
  volume: 'l',
  mass: 'kg',
  temperature: 'k',
  speed: 'ms',
  time: 's',
  data: 'byte',
  pressure: 'pa',
  energy: 'j',
  angle: 'rad',
  fuel: 'kml',
};

/** One of a unit, converted the way the page does it, into the base unit of its category. */
function inBase(category: CategoryId, id: string): number {
  const unit = UnitCatalog.unit(category, id);
  const base = UnitCatalog.unit(category, BASE[category]);
  if (unit === undefined || base === undefined) return Number.NaN;
  const conversion = UnitConverter.convert(1, unit, base);
  return conversion.ok ? conversion.value : Number.NaN;
}

function close(actual: number, expected: number): void {
  expect(Math.abs(actual - expected) / Math.abs(expected)).toBeLessThanOrEqual(1e-12);
}

describe('UnitCatalog', () => {
  it.each(REFERENCE)(
    '%s: 1 %s is worth its published value in the base unit',
    (category, id, base) => {
      const unit = UnitCatalog.unit(category, id);
      expect(unit).toBeDefined();
      close(inBase(category, id), base);
    },
  );

  it.each(TEMPERATURES)(
    'temperature: 1 %s is worth its published value in kelvin',
    (id, kelvin) => {
      close(inBase('temperature', id), kelvin);
    },
  );

  it('checks every unit of the table against a reference', () => {
    const units = UnitCatalog.categories.flatMap((category) =>
      UnitCatalog.unitsOf(category.id).map((unit) => `${category.id}:${unit.id}`),
    );
    const checked = [
      ...REFERENCE.map(([category, id]) => `${category}:${id}`),
      ...TEMPERATURES.map(([id]) => `temperature:${id}`),
    ];
    expect(new Set(checked)).toEqual(new Set(units));
  });

  it('has twelve categories, each with an example pair of its own units', () => {
    expect(UnitCatalog.categories).toHaveLength(12);
    for (const category of UnitCatalog.categories) {
      expect(UnitCatalog.unit(category.id, category.example.from)).toBeDefined();
      expect(UnitCatalog.unit(category.id, category.example.to)).toBeDefined();
      expect(category.example.from).not.toBe(category.example.to);
    }
  });

  it('gives every unit an id unique in its category, a name and a symbol in both languages', () => {
    for (const category of UnitCatalog.categories) {
      const units = UnitCatalog.unitsOf(category.id);
      expect(new Set(units.map((unit) => unit.id)).size).toBe(units.length);
      for (const unit of units) {
        expect(unit.name.en && unit.name.fr && unit.symbol.en && unit.symbol.fr).toBeTruthy();
      }
    }
  });

  it('writes bytes with French symbols in French and English ones in English', () => {
    const kilobyte = UnitCatalog.unit('data', 'kb');
    expect(kilobyte?.symbol).toEqual({ en: 'kB', fr: 'Ko' });
    expect(UnitCatalog.unit('data', 'kib')?.symbol).toEqual({ en: 'KiB', fr: 'Kio' });
    expect(String(kilobyte)).toBe('kB');
  });

  it('writes its English names the American way, as the rest of the site does', () => {
    const names = UnitCatalog.categories.flatMap((category) =>
      UnitCatalog.unitsOf(category.id).map((unit) => unit.name.en),
    );
    expect(names.filter((name) => /metre|litre/i.test(name))).toEqual([]);
    expect(UnitCatalog.unit('length', 'm')?.name.en).toBe('Meter');
    expect(UnitCatalog.unit('volume', 'l')?.name.en).toBe('Liter');
  });

  it('names the units whose name could mislead precisely', () => {
    expect(UnitCatalog.unit('energy', 'cal')?.name).toEqual({
      en: 'Calorie (thermochemical)',
      fr: 'Calorie (thermochimique)',
    });
    expect(UnitCatalog.unit('pressure', 'psi')?.name).toEqual({
      en: 'Pound-force per square inch',
      fr: 'Livre-force par pouce carré',
    });
    expect(UnitCatalog.unit('length', 'pt')?.name).toEqual({
      en: 'PostScript point (1/72 in)',
      fr: 'Point PostScript (1/72 in)',
    });
  });

  it('knows its categories, and nothing else', () => {
    expect(UnitCatalog.isCategory('energy')).toBe(true);
    expect(UnitCatalog.isCategory('currency')).toBe(false);
    expect(UnitCatalog.unit('length', 'kg')).toBeUndefined();
    expect(() => UnitCatalog.category('currency' as CategoryId)).toThrow(RangeError);
  });
});
