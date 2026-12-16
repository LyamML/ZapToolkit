import { planSymmetry, type MirrorStrip, type SymmetrySettings } from './Symmetry';

const settings = (change: Partial<SymmetrySettings> = {}): SymmetrySettings => ({
  axis: 'vertical',
  column: { position: 0.5, keep: 'start' },
  row: { position: 0.5, keep: 'start' },
  even: false,
  ...change,
});

/** The source pixel shown at each pixel of the result, along one side. */
function pixels(strips: readonly MirrorStrip[]): number[] {
  const shown: number[] = [];
  for (const { from, to, length, flipped } of strips) {
    for (let index = 0; index < length; index += 1) {
      shown[to + index] = flipped ? from + length - 1 - index : from + index;
    }
  }
  return shown;
}

const columns = (width: number, change: Partial<SymmetrySettings>): number[] =>
  pixels(planSymmetry({ width, height: 1 }, settings(change)).columns);

describe('planSymmetry', () => {
  it('reflects the left half on the right', () => {
    expect(columns(6, {})).toEqual([0, 1, 2, 2, 1, 0]);
  });

  it('reflects the right half on the left', () => {
    expect(columns(6, { column: { position: 0.5, keep: 'end' } })).toEqual([5, 4, 3, 3, 4, 5]);
  });

  it('cuts the reflection at the edge when more than half is kept', () => {
    expect(columns(10, { column: { position: 0.7, keep: 'start' } })).toEqual([
      0, 1, 2, 3, 4, 5, 6, 6, 5, 4,
    ]);
  });

  it('goes on reflecting when less than half is kept, so that no area stays empty', () => {
    expect(columns(10, { column: { position: 0.3, keep: 'start' } })).toEqual([
      0, 1, 2, 2, 1, 0, 0, 1, 2, 2,
    ]);
    expect(columns(10, { column: { position: 0.7, keep: 'end' } })).toEqual([
      7, 7, 8, 9, 9, 8, 7, 7, 8, 9,
    ]);
  });

  it('leaves the other direction alone, except with both', () => {
    const size = { width: 4, height: 4 };
    const of = (axis: SymmetrySettings['axis']) => {
      const plan = planSymmetry(size, settings({ axis }));
      return [pixels(plan.columns), pixels(plan.rows)];
    };
    const same = [0, 1, 2, 3];
    const mirrored = [0, 1, 1, 0];
    expect(of('vertical')).toEqual([mirrored, same]);
    expect(of('horizontal')).toEqual([same, mirrored]);
    expect(of('both')).toEqual([mirrored, mirrored]);
  });

  it('keeps the whole image, or only the part centred on the line', () => {
    const size = { width: 10, height: 8 };
    const column = { position: 0.7, keep: 'start' } as const;
    expect(planSymmetry(size, settings({ column })).frame).toEqual({
      x: 0,
      y: 0,
      width: 10,
      height: 8,
    });
    const { frame, columns: strips } = planSymmetry(size, settings({ column, even: true }));
    expect(frame).toEqual({ x: 4, y: 0, width: 6, height: 8 });
    const kept = pixels(strips).slice(frame.x, frame.x + frame.width);
    expect(kept).toEqual([...kept].reverse());
  });

  it('stays valid on tiny images and lines out of range', () => {
    for (const keep of ['start', 'end'] as const) {
      for (const position of [-1, 0, 0.5, 1, 2]) {
        for (const width of [1, 2, 3, 500]) {
          const plan = planSymmetry(
            { width, height: 1 },
            settings({ column: { position, keep }, even: true }),
          );
          const shown = pixels(plan.columns);
          expect(shown).toHaveLength(width);
          expect(shown.every((pixel) => pixel >= 0 && pixel < width)).toBe(true);
          expect(plan.columns.length).toBeLessThanOrEqual(21);
          expect(plan.frame.width).toBeGreaterThan(0);
        }
      }
    }
  });
});
