import { ByteCodec, faultAt, type DecodedBytes } from './Codec';
import type { CodecFault, CodecId, HexOptions, RadixOptions, Separator } from './EncodingTypes';
import { hexValue, isWhiteSpace, joinBytes } from './Scan';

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

/** White space, commas, semicolons and colons: what separates two groups. */
function isSeparator(code: number): boolean {
  return code === 0x2c || code === 0x3b || code === 0x3a || isWhiteSpace(code);
}

/** The length of the prefix written at `offset` (any case), or 0. */
function prefixAt(
  text: string,
  offset: number,
  prefixes: readonly Prefix[],
  inGroup: boolean,
): number {
  const first = text.charCodeAt(offset) | 0x20;
  for (const { text: written, anywhere } of prefixes) {
    if (
      (anywhere || !inGroup) &&
      (written.charCodeAt(0) | 0x20) === first &&
      text.slice(offset, offset + written.length).toLowerCase() === written
    ) {
      return written.length;
    }
  }
  return 0;
}

/**
 * Reads a text as groups of digits: white space, commas, semicolons and colons (and dashes
 * where `dash` says so) separate them; prefixes are skipped. Each group is handed to `onGroup`
 * by its bounds, without making a string of it; a fault of `onGroup` stops the reading.
 * Shared by the four bases and the code points: one reader of groups, tested once (spec § 6).
 */
export function scanGroups(
  text: string,
  isDigit: (code: number) => boolean,
  prefixes: readonly Prefix[],
  dash: boolean,
  onGroup: (start: number, end: number) => CodecFault | undefined,
): CodecFault | undefined {
  let start = -1;
  let offset = 0;
  while (offset < text.length) {
    const code = text.charCodeAt(offset);
    const separator = isSeparator(code) || (dash && code === 0x2d);
    const prefix = separator ? 0 : prefixAt(text, offset, prefixes, start >= 0);
    if (separator || prefix > 0) {
      if (start >= 0) {
        const fault = onGroup(start, offset);
        if (fault !== undefined) return fault;
      }
      start = -1;
      offset += separator ? 1 : prefix;
      continue;
    }
    if (!isDigit(code)) {
      const whole = String.fromCodePoint(text.codePointAt(offset) ?? 0);
      return faultAt(text, { code: 'invalid-char', offset, char: whole });
    }
    if (start < 0) start = offset;
    offset += 1;
  }
  return start >= 0 ? onGroup(start, text.length) : undefined;
}

/** The groups of digits of a text, as strings (see `scanGroups`). */
export function readGroups(
  text: string,
  isDigit: (code: number) => boolean,
  prefixes: readonly Prefix[],
  dash: boolean,
): DigitGroup[] | CodecFault {
  const groups: DigitGroup[] = [];
  const fault = scanGroups(text, isDigit, prefixes, dash, (start, end) => {
    groups.push({ offset: start, digits: text.slice(start, end) });
    return undefined;
  });
  return fault ?? groups;
}

interface RadixSetup {
  readonly id: CodecId;
  readonly radix: number;
  /** Digits written for each byte; none: as many as the value needs (decimal). */
  readonly width: number | undefined;
  readonly prefixes: readonly Prefix[];
  readonly dash: boolean;
}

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
    const width = this.setup.width ?? 0;
    const written = Array.from({ length: 256 }, (_, byte) => {
      const digits = byte.toString(this.setup.radix).padStart(width, '0');
      return upper ? digits.toUpperCase() : digits;
    });
    return joinBytes(bytes, written, SEPARATOR_TEXT[options.separator]);
  }

  protected decodeBytes(text: string): DecodedBytes | CodecFault {
    const { radix, prefixes, dash } = this.setup;
    // A byte takes at least one digit: the text is long enough a room.
    const out: ByteSink = { bytes: new Uint8Array(text.length), at: 0 };
    const fault = scanGroups(
      text,
      (code) => {
        const value = hexValue(code);
        return value >= 0 && value < radix;
      },
      prefixes,
      dash,
      (start, end) => this.readGroup(text, start, end, out),
    );
    return fault ?? { bytes: out.bytes.slice(0, out.at), notes: [] };
  }

  /** One group: one byte, or a run of fixed-width bytes written without separators. */
  private readGroup(
    text: string,
    start: number,
    end: number,
    out: ByteSink,
  ): CodecFault | undefined {
    const { radix, width } = this.setup;
    const length = end - start;
    if (radix === 16 && length % 2 === 1) {
      return faultAt(text, { code: 'odd-digits', offset: end });
    }
    const whole = radix !== 16 && (width === undefined || length <= width || length % width !== 0);
    const step = whole ? length : (width ?? 2);
    for (let at = start; at < end; at += step) {
      let value = 0;
      for (let index = at; index < at + step; index += 1) {
        value = value * radix + hexValue(text.charCodeAt(index));
      }
      if (value > 255) {
        return faultAt(text, {
          code: 'byte-too-large',
          offset: at,
          value: text.slice(at, at + step),
          max: (255).toString(radix),
        });
      }
      out.bytes[out.at] = value;
      out.at += 1;
    }
    return undefined;
  }
}

/** Bytes written one by one into a room known to be large enough. */
interface ByteSink {
  readonly bytes: Uint8Array;
  at: number;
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
