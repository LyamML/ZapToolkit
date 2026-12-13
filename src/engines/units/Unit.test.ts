import { describe, expect, it } from 'vitest';

import { AffineUnit } from './Unit';
import { UnitCatalog } from './UnitCatalog';

describe('Unit', () => {
  it('knows where the absolute zero sits on each temperature scale', () => {
    const zero = (id: string): number | undefined => {
      const unit = UnitCatalog.unit('temperature', id);
      return unit instanceof AffineUnit ? unit.absoluteZero : undefined;
    };
    expect(zero('c')).toBe(-273.15);
    expect(zero('f')).toBe(-459.67);
    expect(zero('k')).toBe(0);
    expect(zero('r')).toBe(0);
  });

  it('checks a huge temperature without overflowing', () => {
    expect(UnitCatalog.unit('temperature', 'f')?.check(1.7e308)).toBeUndefined();
    expect(UnitCatalog.unit('temperature', 'f')?.check(-1.7e308)).toBe('below-absolute-zero');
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
