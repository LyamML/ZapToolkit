import { ErrorCorrection } from './ErrorCorrection';

describe('ErrorCorrection', () => {
  it('knows how much of the symbol each level can lose', () => {
    expect(ErrorCorrection.LEVELS.map((level) => ErrorCorrection.recoveryPercent(level))).toEqual([
      7, 15, 25, 30,
    ]);
  });

  it('defaults to M (D-043)', () => {
    expect(ErrorCorrection.DEFAULT).toBe('M');
  });

  it('forces H as soon as there is a logo, whatever was chosen (D-043)', () => {
    expect(ErrorCorrection.effective('L', { hasLogo: true })).toBe('H');
    expect(ErrorCorrection.effective('Q', { hasLogo: false })).toBe('Q');
  });

  it('tells a level from any other string', () => {
    expect(ErrorCorrection.isLevel('Q')).toBe(true);
    expect(ErrorCorrection.isLevel('q')).toBe(false);
    expect(ErrorCorrection.isLevel('X')).toBe(false);
  });
});
