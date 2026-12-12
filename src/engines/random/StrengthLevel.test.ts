import { segmentsOf, strengthOf } from './StrengthLevel';

describe('strengthOf (ANSSI guide, 2021, table 3)', () => {
  it.each([
    [0, 'weak'],
    [64.9, 'weak'],
    [65, 'fair'],
    [84.9, 'fair'],
    [85, 'strong'],
    [99.9, 'strong'],
    [100, 'very-strong'],
    [700, 'very-strong'],
  ] as const)('%s bits is %s', (bits, level) => {
    expect(strengthOf(bits)).toBe(level);
  });

  it('fills one to four segments', () => {
    expect(
      ['weak', 'fair', 'strong', 'very-strong'].map((level) => segmentsOf(level as never)),
    ).toEqual([1, 2, 3, 4]);
  });
});
