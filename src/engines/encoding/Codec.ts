import type { DetectedFile } from './FileSignature';
import { FileSignature } from './FileSignature';
import type {
  CodecFault,
  CodecId,
  CodecInput,
  CodecNote,
  CodecResult,
  Target,
} from './EncodingTypes';
import { joinBytes } from './Scan';
import { Utf8, countCodePoints, countInvisible, positionOf } from './Utf8';

/** A coding of the list: both directions, results as values, never an exception (spec § 6). */
export interface Codec<O> {
  readonly id: CodecId;
  encode(input: CodecInput, options: O): CodecResult;
  decode(text: string, options: O, target: Target): CodecResult;
}

/** Thrown by a writer past the output limit, caught by the codec: never reaches the caller. */
export class OutputLimitReached extends Error {
  constructor(readonly limit: number) {
    super('Output limit reached');
  }
}

/**
 * Builds an output piece by piece and stops past the limit, so a coding that grows a text
 * (binary: × 9) never holds more than the limit in memory, and nothing partial is given (E6).
 */
export class OutputWriter {
  private readonly parts: string[] = [];
  private length = 0;
  private chunk = '';

  constructor(private readonly limit: number) {}

  /** Counts a size written elsewhere, measured before it is written. */
  reserve(size: number): void {
    this.length += size;
    if (this.length > this.limit) throw new OutputLimitReached(this.limit);
  }

  write(text: string): void {
    this.reserve(text.length);
    this.chunk += text;
    if (this.chunk.length > 8192) {
      this.parts.push(this.chunk);
      this.chunk = '';
    }
  }

  toString(): string {
    this.parts.push(this.chunk);
    this.chunk = '';
    return this.parts.join('');
  }
}

/** A fault at an offset of the input, with its position in characters (spec E2). */
export function faultAt(text: string, fault: UnplacedFault): CodecFault {
  return { ...fault, position: positionOf(text, fault.offset) };
}

/** A fault of the input, before its position in characters is counted. */
type UnplacedFault =
  Extract<CodecFault, { readonly offset: number }> extends infer F
    ? F extends unknown
      ? Omit<F, 'position'>
      : never
    : never;

export function isFault(value: unknown): value is CodecFault {
  return typeof value === 'object' && value !== null && 'code' in value && !('bytes' in value);
}

/** What a decoding to bytes gives besides the bytes: notes, the type a data URI announces. */
export interface DecodedBytes {
  readonly bytes: Uint8Array;
  readonly notes: readonly CodecNote[];
  /** The type of a `data:` prefix, as written. */
  readonly declaredType?: string | undefined;
}

function textResult(
  text: string,
  notes: readonly CodecNote[],
  stats: { inputChars: number; inputBytes: number; codePoints?: number },
): CodecResult {
  return {
    kind: 'text',
    text,
    notes,
    stats: {
      ...stats,
      outputChars: countCodePoints(text),
      outputBytes: Utf8.length(text),
    },
  };
}

/** The notes of a decoded text: its invisible characters (spec § 5). */
function invisibleNotes(text: string): CodecNote[] {
  const count = countInvisible(text);
  return count === 0 ? [] : [{ code: 'invisible', count }];
}

function catchLimit(run: () => CodecResult): CodecResult {
  try {
    return run();
  } catch (error) {
    if (error instanceof OutputLimitReached) {
      return { kind: 'fault', fault: { code: 'output-too-large', limit: error.limit } };
    }
    throw error;
  }
}

/**
 * A coding of bytes (Base64, Base32, hexadecimal, binary, octal, decimal bytes): a text is
 * coded through its UTF-8, a decoding gives bytes that are read back as strict UTF-8 (spec 2.2).
 */
export abstract class ByteCodec<O> implements Codec<O> {
  abstract readonly id: CodecId;

  constructor(protected readonly maxOutput: number) {}

  /** The length of the coded text, known before it is written (E6). */
  protected abstract encodedLength(bytes: Uint8Array, options: O, type: string): number;

  protected abstract encodeBytes(bytes: Uint8Array, options: O, type: string): string;

  protected abstract decodeBytes(text: string, options: O): DecodedBytes | CodecFault;

  encode(input: CodecInput, options: O): CodecResult {
    const { bytes, loneSurrogates } =
      input.kind === 'text' ? Utf8.encode(input.text) : { bytes: input.bytes, loneSurrogates: 0 };
    // The type of a file: read in its bytes first, then the one the browser gave (A4).
    const type = input.kind === 'bytes' ? (FileSignature.detect(bytes)?.mime ?? input.type) : '';
    if (this.encodedLength(bytes, options, type) > this.maxOutput) {
      return { kind: 'fault', fault: { code: 'output-too-large', limit: this.maxOutput } };
    }
    const text = this.encodeBytes(bytes, options, type);
    const notes: CodecNote[] =
      loneSurrogates > 0 ? [{ code: 'lone-surrogates', count: loneSurrogates }] : [];
    return {
      kind: 'text',
      text,
      notes,
      stats: {
        inputChars: input.kind === 'text' ? countCodePoints(input.text) : bytes.length,
        inputBytes: bytes.length,
        outputChars: text.length,
        outputBytes: text.length,
      },
    };
  }

  decode(text: string, options: O, target: Target): CodecResult {
    const decoded = this.decodeBytes(text, options);
    if (isFault(decoded)) return { kind: 'fault', fault: decoded };
    const { bytes } = decoded;
    const base = { inputChars: countCodePoints(text), inputBytes: Utf8.length(text) };
    if (target === 'file') {
      const detected = FileSignature.detect(bytes);
      return {
        kind: 'file',
        bytes,
        detected,
        notes: [...decoded.notes, ...typeNotes(decoded.declaredType, detected)],
        stats: { ...base, outputChars: 0, outputBytes: bytes.length },
      };
    }
    const read = Utf8.decodeStrict(bytes);
    if (!read.ok) return notUtf8(bytes, read.byte, this.maxOutput, base);
    return catchLimit(() =>
      textResult(read.text, [...decoded.notes, ...invisibleNotes(read.text)], base),
    );
  }
}

/** The note when a `data:` prefix announces another type than the bytes (A5). */
function typeNotes(declared: string | undefined, detected: DetectedFile | undefined): CodecNote[] {
  if (declared === undefined || declared === '') return [];
  if (detected === undefined) {
    // Bytes of no known type under a label Zap could check: the label lies all the same.
    return FileSignature.knows(declared)
      ? [{ code: 'declared-type', declared, detected: undefined }]
      : [];
  }
  const announced = declared.toLowerCase();
  if (announced === detected.mime || (announced === 'image/jpg' && detected.mime === 'image/jpeg'))
    return [];
  return [{ code: 'declared-type', declared, detected: detected.mime }];
}

/** Bytes that are not UTF-8 text (E3): shown in hexadecimal, maybe a file to see (A6). */
function notUtf8(
  bytes: Uint8Array,
  byte: number,
  limit: number,
  input: { readonly inputChars: number; readonly inputBytes: number },
): CodecResult {
  return catchLimit(() => ({
    kind: 'not-utf8',
    bytes,
    byte,
    hex: hexOf(bytes, limit),
    detected: FileSignature.detect(bytes),
    stats: { ...input, outputChars: 0, outputBytes: bytes.length },
  }));
}

const HEX_BYTES = Array.from({ length: 256 }, (_, byte) => byte.toString(16).padStart(2, '0'));

/** Bytes in lower-case hexadecimal, separated by spaces, as E3 shows them. */
export function hexOf(bytes: Uint8Array, limit: number): string {
  if (Math.max(0, bytes.length * 3 - 1) > limit) throw new OutputLimitReached(limit);
  return joinBytes(bytes, HEX_BYTES, ' ');
}

/**
 * The output of a text coding, or why there is none. A decoding that gives bytes (URL) leaves
 * them to be read as UTF-8 here, like the codings of bytes.
 */
export type TextOutcome =
  | { readonly text: string; readonly notes?: readonly CodecNote[] }
  | { readonly bytes: Uint8Array }
  | CodecFault;

/**
 * A coding of characters (code points, escapes, URL, HTML entities, ROT13): it works on the
 * text itself, never on UTF-16 units alone (spec 2.2).
 */
export abstract class TextCodec<O> implements Codec<O> {
  abstract readonly id: CodecId;

  constructor(protected readonly maxOutput: number) {}

  protected abstract encodeText(text: string, options: O, out: OutputWriter): TextOutcome;

  protected abstract decodeText(text: string, options: O, out: OutputWriter): TextOutcome;

  /** How many code points were read or written, for the status line of the code points. */
  protected readonly codePoints?: (input: string, output: string, decoding: boolean) => number;

  encode(input: CodecInput, options: O): CodecResult {
    if (input.kind === 'bytes') {
      // Codings of characters take a text: the bytes of a file are read as UTF-8 first.
      const read = Utf8.decodeStrict(input.bytes);
      if (!read.ok) {
        const size = input.bytes.length;
        return notUtf8(input.bytes, read.byte, this.maxOutput, {
          inputChars: size,
          inputBytes: size,
        });
      }
      return this.encode({ kind: 'text', text: read.text }, options);
    }
    const text = input.text;
    return this.run(text, (out) => this.encodeText(text, options, out), false);
  }

  decode(text: string, options: O): CodecResult {
    return this.run(text, (out) => this.decodeText(text, options, out), true);
  }

  private run(
    text: string,
    work: (out: OutputWriter) => TextOutcome,
    decoding: boolean,
  ): CodecResult {
    return catchLimit(() => {
      const outcome = work(new OutputWriter(this.maxOutput));
      if (isFault(outcome)) return { kind: 'fault', fault: outcome };
      const input = { inputChars: countCodePoints(text), inputBytes: Utf8.length(text) };
      let output: string;
      let notes: readonly CodecNote[] = [];
      if ('bytes' in outcome) {
        const read = Utf8.decodeStrict(outcome.bytes);
        if (!read.ok) return notUtf8(outcome.bytes, read.byte, this.maxOutput, input);
        output = read.text;
      } else {
        output = outcome.text;
        notes = outcome.notes ?? [];
      }
      const codePoints = this.codePoints?.(text, output, decoding);
      return textResult(output, [...notes, ...(decoding ? invisibleNotes(output) : [])], {
        ...input,
        ...(codePoints === undefined ? {} : { codePoints }),
      });
    });
  }
}
