import { ByteCodec, OutputWriter, faultAt, type DecodedBytes } from './Codec';
import type { CodecFault, CodecId, HexOptions, RadixOptions, Separator } from './EncodingTypes';

/** What a separator writes between two bytes or two code points. */
export const SEPARATOR_TEXT: Readonly<Record<Separator, string>> = {
  space: ' ',
  none: '',
  comma: ', ',
  line: '\n',
};

/** A prefix a group may start with (`0x`), maybe anywhere in a run of groups (`\x41\x42`). */
export interface Prefix {
  readonly text: string;
  readonly anywhere: boolean;
}

/** A run of digits, and where it starts in the input. */
export interface DigitGroup {
  readonly offset: number;
  readonly digits: string;
}

/**
 * Cuts a text into groups of digits: white space, commas, semicolons and colons (and dashes
 * where `dash` says so) separate them; prefixes are skipped. Shared by the four bases and the
 * code points: one reader of groups, tested once (spec § 6).
 */
export function readGroups(
  text: string,
  isDigit: (char: string) => boolean,
  prefixes: readonly Prefix[],
  dash: boolean,
): DigitGroup[] | CodecFault {
  const groups: DigitGroup[] = [];
  let offset = 0;
  let start = -1;
  let digits = '';
  const close = (): void => {
    if (start >= 0 && digits !== '') groups.push({ offset: start, digits });
    start = -1;
    digits = '';
  };
  while (offset < text.length) {
    const char = text.charAt(offset);
    if (/[\s,;:]/.test(char) || (dash && char === '-')) {
      close();
      offset += 1;
      continue;
    }
    const prefix = prefixes.find(
      ({ text: written, anywhere }) =>
        (anywhere || digits === '') &&
        text.slice(offset, offset + written.length).toLowerCase() === written,
    );
    if (prefix !== undefined) {
      close();
      offset += prefix.text.length;
      continue;
    }
    if (!isDigit(char)) {
      const whole = String.fromCodePoint(text.codePointAt(offset) ?? 0);
      return faultAt(text, { code: 'invalid-char', offset, char: whole });
    }
    if (start < 0) start = offset;
    digits += char;
    offset += 1;
  }
  close();
  return groups;
}

interface RadixSetup {
  readonly id: CodecId;
  readonly radix: number;
  /** Digits written for each byte; none: as many as the value needs (decimal). */
  readonly width: number | undefined;
  readonly prefixes: readonly Prefix[];
  readonly dash: boolean;
}

const DIGITS = '0123456789abcdef';

/**
 * Bytes written in a base (16, 2, 8 or 10), one group per byte (spec 1). Decoding reads
 * groups of at most one byte; a run without separators is cut into bytes when the base has
 * a fixed width (binary by 8, octal by 3, hexadecimal by 2).
 */
export class RadixCodec<O extends RadixOptions> extends ByteCodec<O> {
  readonly id: CodecId;

  constructor(
    maxOutput: number,
    private readonly setup: RadixSetup,
  ) {
    super(maxOutput);
    this.id = setup.id;
  }

  protected encodedLength(bytes: Uint8Array, options: O): number {
    const separator = SEPARATOR_TEXT[options.separator].length;
    const between = Math.max(0, bytes.length - 1) * separator;
    if (this.setup.width !== undefined) return bytes.length * this.setup.width + between;
    let digits = 0;
    for (const byte of bytes) digits += byte < 10 ? 1 : byte < 100 ? 2 : 3;
    return digits + between;
  }

  protected encodeBytes(bytes: Uint8Array, options: O): string {
    const upper = (options as RadixOptions & { readonly upper?: boolean }).upper === true;
    const separator = SEPARATOR_TEXT[options.separator];
    const width = this.setup.width ?? 0;
    const written = Array.from({ length: 256 }, (_, byte) => {
      const digits = byte.toString(this.setup.radix).padStart(width, '0');
      return upper ? digits.toUpperCase() : digits;
    });
    const out = new OutputWriter(Number.POSITIVE_INFINITY);
    bytes.forEach((byte, index) => {
      out.write(index === 0 ? (written[byte] ?? '') : `${separator}${written[byte] ?? ''}`);
    });
    return out.toString();
  }

  protected decodeBytes(text: string): DecodedBytes | CodecFault {
    const { radix, prefixes, dash } = this.setup;
    const groups = readGroups(
      text,
      (char) => {
        const value = DIGITS.indexOf(char.toLowerCase());
        return value >= 0 && value < radix;
      },
      prefixes,
      dash,
    );
    if (!Array.isArray(groups)) return groups;
    const bytes: number[] = [];
    for (const group of groups) {
      const fault = this.readGroup(text, group, bytes);
      if (fault !== undefined) return fault;
    }
    return { bytes: Uint8Array.from(bytes), notes: [] };
  }

  /** One group: one byte, or a run of fixed-width bytes written without separators. */
  private readGroup(text: string, group: DigitGroup, bytes: number[]): CodecFault | undefined {
    const { radix, width } = this.setup;
    const max = (255).toString(radix);
    if (radix === 16) {
      if (group.digits.length % 2 === 1) {
        return faultAt(text, { code: 'odd-digits', offset: group.offset + group.digits.length });
      }
    } else if (
      width === undefined ||
      group.digits.length <= width ||
      group.digits.length % width !== 0
    ) {
      const value = Number.parseInt(group.digits, radix);
      if (value > 255) {
        return faultAt(text, {
          code: 'byte-too-large',
          offset: group.offset,
          value: group.digits,
          max,
        });
      }
      bytes.push(value);
      return undefined;
    }
    const step = width ?? 2;
    for (let at = 0; at < group.digits.length; at += step) {
      const digits = group.digits.slice(at, at + step);
      const value = Number.parseInt(digits, radix);
      if (value > 255) {
        return faultAt(text, {
          code: 'byte-too-large',
          offset: group.offset + at,
          value: digits,
          max,
        });
      }
      bytes.push(value);
    }
    return undefined;
  }
}

export function hexCodec(maxOutput: number): RadixCodec<HexOptions> {
  return new RadixCodec(maxOutput, {
    id: 'hex',
    radix: 16,
    width: 2,
    prefixes: [
      { text: '0x', anywhere: false },
      { text: '\\x', anywhere: true },
    ],
    dash: true,
  });
}

export function binaryCodec(maxOutput: number): RadixCodec<RadixOptions> {
  return new RadixCodec(maxOutput, {
    id: 'binary',
    radix: 2,
    width: 8,
    prefixes: [{ text: '0b', anywhere: false }],
    dash: false,
  });
}

export function octalCodec(maxOutput: number): RadixCodec<RadixOptions> {
  return new RadixCodec(maxOutput, {
    id: 'octal',
    radix: 8,
    width: 3,
    prefixes: [
      { text: '0o', anywhere: false },
      { text: '\\', anywhere: true },
    ],
    dash: false,
  });
}

export function decimalCodec(maxOutput: number): RadixCodec<RadixOptions> {
  return new RadixCodec(maxOutput, {
    id: 'decimal',
    radix: 10,
    width: undefined,
    prefixes: [],
    dash: false,
  });
}
