import { assertBase } from './Radix';

export interface FormatOptions {
  /**
   * `standard` groups binary and hexadecimal by 4 digits and the others by 3 (4 past
   * base 10); `bytes` groups binary by 8 and hexadecimal by 2.
   */
  readonly grouping: 'none' | 'standard' | 'bytes';
  /** What goes between two groups: a space to read, an underscore to paste in code. */
  readonly separator: 'space' | 'underscore';
  /** `0b`, `0o` or `0x` before binary, octal and hexadecimal. */
  readonly prefix: boolean;
  /** Letters as capitals (`FF`) rather than lowercase (`ff`). */
  readonly uppercase: boolean;
}

export const DEFAULT_FORMAT: FormatOptions = {
  grouping: 'none',
  separator: 'space',
  prefix: false,
  uppercase: true,
};

const PREFIXES: Readonly<Record<number, string>> = { 2: '0b', 8: '0o', 16: '0x' };

/** Digits per group, and whether a short first group is filled with zeros. */
function groupOf(base: number, grouping: 'standard' | 'bytes'): { size: number; pad: boolean } {
  switch (base) {
    case 2:
      return { size: grouping === 'bytes' ? 8 : 4, pad: true };
    case 16:
      return { size: grouping === 'bytes' ? 2 : 4, pad: true };
    case 8:
    case 10:
      return { size: 3, pad: false };
    default:
      return { size: 4, pad: false };
  }
}

/** Writes whole numbers in a base, as asked: capitals, prefix, groups of digits. */
export class RadixFormatter {
  readonly #options: FormatOptions;

  constructor(options: FormatOptions = DEFAULT_FORMAT) {
    this.#options = options;
  }

  /** `minDigits` fills the number with zeros on the left: 8 binary digits for a byte. */
  format(value: bigint, base: number, minDigits = 0): string {
    assertBase(base);
    const { grouping, separator, prefix, uppercase } = this.#options;
    const magnitude = (value < 0n ? -value : value).toString(base);
    let digits = (uppercase ? magnitude.toUpperCase() : magnitude).padStart(minDigits, '0');
    if (grouping !== 'none') {
      const { size, pad } = groupOf(base, grouping);
      if (pad) digits = digits.padStart(Math.ceil(digits.length / size) * size, '0');
      const groups: string[] = [];
      for (let end = digits.length; end > 0; end -= size) {
        groups.unshift(digits.slice(Math.max(0, end - size), end));
      }
      digits = groups.join(separator === 'space' ? ' ' : '_');
    }
    return `${value < 0n ? '-' : ''}${prefix ? (PREFIXES[base] ?? '') : ''}${digits}`;
  }
}
