import { describe, expect, it } from 'vitest';

import { UnitCatalog } from './UnitCatalog';

describe('Unit', () => {
  it('goes back from the base unit to every unit of every category', () => {
    for (const category of UnitCatalog.categories) {
      for (const unit of UnitCatalog.unitsOf(category.id)) {
        expect(unit.fromBase(unit.toBase(7)).toPrecision(12)).toBe((7).toPrecision(12));
      }
    }
  });

  it('accepts the absolute zero itself, and nothing below', () => {
    const celsius = UnitCatalog.unit('temperature', 'c');
    expect(celsius?.check(-273.15)).toBeUndefined();
    expect(celsius?.check(-273.16)).toBe('below-absolute-zero');
  });

  it('accepts any value in a unit that has no limit', () => {
    expect(UnitCatalog.unit('length', 'm')?.check(-5)).toBeUndefined();
  });
});
