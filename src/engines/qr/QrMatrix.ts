const MIN_VERSION = 1;
const MAX_VERSION = 40;

/**
 * The modules of a QR symbol, without its quiet zone: what an encoder produces and
 * what every renderer (canvas, SVG) draws. Immutable.
 */
export class QrMatrix {
  private constructor(
    readonly version: number,
    readonly size: number,
    private readonly dark: readonly (readonly boolean[])[],
  ) {}

  /** Builds a matrix from rows of modules (`true` = dark), checking it is a real QR size. */
  static fromRows(rows: readonly (readonly boolean[])[]): QrMatrix {
    const size = rows.length;
    const version = (size - 17) / 4;
    if (!Number.isInteger(version) || version < MIN_VERSION || version > MAX_VERSION) {
      throw new RangeError(`A QR symbol is 21 to 177 modules wide, got ${String(size)}`);
    }
    if (rows.some((row) => row.length !== size)) {
      throw new RangeError('A QR symbol is square');
    }
    return new QrMatrix(
      version,
      size,
      rows.map((row) => [...row]),
    );
  }

  /** True for a dark module; false for a light one or outside the symbol. */
  isDark(x: number, y: number): boolean {
    return this.dark[y]?.[x] ?? false;
  }
}
