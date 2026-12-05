import { QrMatrix } from './QrMatrix';

function grid(size: number, dark: (x: number, y: number) => boolean): boolean[][] {
  return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => dark(x, y)));
}

describe('QrMatrix', () => {
  it('derives the version from the size (17 + 4 × version)', () => {
    expect(QrMatrix.fromRows(grid(21, () => false)).version).toBe(1);
    expect(QrMatrix.fromRows(grid(177, () => false)).version).toBe(40);
  });

  it('tells dark modules by column and row', () => {
    const matrix = QrMatrix.fromRows(grid(21, (x, y) => x === 3 && y === 0));

    expect(matrix.size).toBe(21);
    expect(matrix.isDark(3, 0)).toBe(true);
    expect(matrix.isDark(0, 3)).toBe(false);
  });

  it('answers false outside the symbol (the quiet zone)', () => {
    const matrix = QrMatrix.fromRows(grid(21, () => true));

    expect(matrix.isDark(-1, 0)).toBe(false);
    expect(matrix.isDark(0, 21)).toBe(false);
  });

  it('copies its rows, so the source can change without changing it', () => {
    const rows = grid(21, () => false);
    const matrix = QrMatrix.fromRows(rows);
    const firstRow = rows[0] ?? [];
    firstRow[0] = true;

    expect(matrix.isDark(0, 0)).toBe(false);
  });

  it('refuses a grid that is not a valid QR size or not square', () => {
    expect(() => QrMatrix.fromRows(grid(22, () => false))).toThrow(RangeError);
    expect(() => QrMatrix.fromRows(grid(181, () => false))).toThrow(RangeError);
    expect(() => QrMatrix.fromRows([...grid(21, () => false).slice(1), []])).toThrow(RangeError);
  });
});
