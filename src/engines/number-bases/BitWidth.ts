export const BIT_WIDTHS = [8, 16, 32, 64] as const;
export type BitWidthSize = (typeof BIT_WIDTHS)[number];

/** How many bits the size of a number takes, whatever its sign; 0 for zero. */
export function bitLength(value: bigint): number {
  const magnitude = value < 0n ? -value : value;
  return magnitude === 0n ? 0 : magnitude.toString(2).length;
}

/**
 * A fixed number of bits (8, 16, 32 or 64) and the two ways to read them: unsigned, or signed
 * in two's complement, where the top bit counts for minus 2 to the power of the width less 1.
 * A bit pattern is a non-negative number below 2 to the power of the width.
 */
export class BitWidth {
  readonly bits: BitWidthSize;
  readonly #size: bigint;

  constructor(bits: BitWidthSize) {
    if (!BIT_WIDTHS.includes(bits)) {
      throw new RangeError(`A width is ${BIT_WIDTHS.join(', ')} bits`);
    }
    this.bits = bits;
    this.#size = 1n << BigInt(bits);
  }

  range(signed: boolean): { readonly min: bigint; readonly max: bigint } {
    return signed
      ? { min: -(this.#size >> 1n), max: (this.#size >> 1n) - 1n }
      : { min: 0n, max: this.#size - 1n };
  }

  fits(value: bigint, signed: boolean): boolean {
    const { min, max } = this.range(signed);
    return value >= min && value <= max;
  }

  /** The bit pattern of a value, or `undefined` when the value does not fit. */
  pattern(value: bigint, signed: boolean): bigint | undefined {
    if (!this.fits(value, signed)) return undefined;
    return value < 0n ? value + this.#size : value;
  }

  /** The value a bit pattern stands for. */
  read(pattern: bigint, signed: boolean): bigint {
    return signed && pattern >= this.#size >> 1n ? pattern - this.#size : pattern;
  }

  /** The bits of a value, the most significant first; `undefined` when it does not fit. */
  bitsOf(value: bigint, signed: boolean): (0 | 1)[] | undefined {
    const pattern = this.pattern(value, signed);
    if (pattern === undefined) return undefined;
    return Array.from({ length: this.bits }, (_, from) =>
      (pattern >> BigInt(this.bits - 1 - from)) & 1n ? 1 : 0,
    );
  }

  /** The value with one bit flipped, counted from the right; `undefined` if there is no such bit. */
  toggle(value: bigint, bit: number, signed: boolean): bigint | undefined {
    const pattern = this.pattern(value, signed);
    if (pattern === undefined || !Number.isInteger(bit) || bit < 0 || bit >= this.bits) {
      return undefined;
    }
    return this.read(pattern ^ (1n << BigInt(bit)), signed);
  }
}

/** The narrowest width, from `from` up, that holds the value; `undefined` past 64 bits. */
export function smallestWidth(
  value: bigint,
  signed: boolean,
  from: BitWidthSize = BIT_WIDTHS[0],
): BitWidthSize | undefined {
  return BIT_WIDTHS.find((bits) => bits >= from && new BitWidth(bits).fits(value, signed));
}

/** A value in one width: as a signed number, only as an unsigned one, or not at all. */
export interface TwosComplementRow {
  readonly width: BitWidthSize;
  readonly status: 'signed' | 'unsigned-only' | 'overflow';
  /** The bits, as a number; `undefined` on overflow. */
  readonly pattern: bigint | undefined;
}

/** The value written in each of the four widths. */
export function twosComplementRows(value: bigint): TwosComplementRow[] {
  return BIT_WIDTHS.map((bits) => {
    const width = new BitWidth(bits);
    const signed = width.pattern(value, true);
    if (signed !== undefined) return { width: bits, status: 'signed', pattern: signed };
    const unsigned = width.pattern(value, false);
    return unsigned === undefined
      ? { width: bits, status: 'overflow', pattern: undefined }
      : { width: bits, status: 'unsigned-only', pattern: unsigned };
  });
}
