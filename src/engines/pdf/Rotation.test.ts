import { Rotation } from './Rotation';

describe('Rotation', () => {
  it('starts upright', () => {
    expect(Rotation.none().degrees).toBe(0);
  });

  it('turns clockwise by quarter turns', () => {
    expect(Rotation.none().plus(1).degrees).toBe(90);
    expect(Rotation.none().plus(3).degrees).toBe(270);
  });

  it('wraps around a full turn in both directions', () => {
    expect(Rotation.of(270).plus(1).degrees).toBe(0);
    expect(Rotation.none().plus(-1).degrees).toBe(270);
    expect(Rotation.of(90).plus(-6).degrees).toBe(270);
  });

  it('normalises any multiple of 90 degrees', () => {
    expect(Rotation.of(450).degrees).toBe(90);
    expect(Rotation.of(-90).degrees).toBe(270);
  });

  it('rejects angles that are not quarter turns', () => {
    expect(() => Rotation.of(45)).toThrow(RangeError);
    expect(() => Rotation.none().plus(0.5)).toThrow(RangeError);
  });

  it('compares by value', () => {
    expect(Rotation.of(90).equals(Rotation.none().plus(1))).toBe(true);
    expect(Rotation.of(90).equals(Rotation.of(180))).toBe(false);
  });
});
