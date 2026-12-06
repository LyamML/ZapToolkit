import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFFlateStream,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from '@cantoo/pdf-lib';
import { Inflate } from 'fflate';

import { ZapError } from '../shared/ZapError';

/** Small, typed readers of pdf-lib objects: a missing or wrong value reads as `undefined`. */

export function resolve(context: PDFContext, value: PDFObject | undefined): PDFObject | undefined {
  return value instanceof PDFRef ? context.lookup(value) : value;
}

export function dictAt(context: PDFContext, dict: PDFDict, key: string): PDFDict | undefined {
  const value = resolve(context, dict.get(PDFName.of(key)));
  return value instanceof PDFDict ? value : undefined;
}

export function arrayAt(context: PDFContext, dict: PDFDict, key: string): PDFArray | undefined {
  const value = resolve(context, dict.get(PDFName.of(key)));
  return value instanceof PDFArray ? value : undefined;
}

export function numberAt(context: PDFContext, dict: PDFDict, key: string): number | undefined {
  const value = resolve(context, dict.get(PDFName.of(key)));
  return value instanceof PDFNumber ? value.asNumber() : undefined;
}

export function nameAt(context: PDFContext, dict: PDFDict, key: string): string | undefined {
  const value = resolve(context, dict.get(PDFName.of(key)));
  return value instanceof PDFName ? value.decodeText() : undefined;
}

export function streamAt(context: PDFContext, dict: PDFDict, key: string): PDFStream | undefined {
  const value = resolve(context, dict.get(PDFName.of(key)));
  return value instanceof PDFStream ? value : undefined;
}

export function numbersOf(context: PDFContext, array: PDFArray | undefined): number[] {
  if (array === undefined) {
    return [];
  }
  return array.asArray().map((item) => {
    const value = resolve(context, item);
    return value instanceof PDFNumber ? value.asNumber() : 0;
  });
}

/** A decoded stream may not be larger than this (spec § 7, Flate bomb). */
export const MAX_STREAM_BYTES = 64 * 1024 * 1024;

/** Compressed bytes given to the inflater at a time: one step yields at most ≈ 16 MB. */
const INFLATE_STEP = 16 * 1024;

/** A stream or a page asks for more than the limits allow (decoded size, operations…). */
export class PdfContentLimitError extends ZapError {
  constructor(message: string) {
    super(message, 'content-too-large');
  }
}

function filtersOf(stream: PDFRawStream): string[] {
  const filter = stream.dict.lookup(PDFName.of('Filter'));
  if (filter instanceof PDFName) {
    return [filter.decodeText()];
  }
  if (filter instanceof PDFArray) {
    return filter.asArray().map((item) => (item instanceof PDFName ? item.decodeText() : ''));
  }
  return [];
}

function joinChunks(chunks: readonly Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/**
 * Inflates zlib data a slice at a time and stops as soon as the output passes `limit`: a
 * small crafted stream that would inflate to gigabytes is refused before it fills the memory.
 * A damaged tail keeps what was read before it, as PDF readers do.
 */
export function boundedInflate(data: Uint8Array, limit: number = MAX_STREAM_BYTES): Uint8Array {
  const chunks: Uint8Array[] = [];
  let total = 0;
  const inflater = new Inflate((chunk) => {
    total += chunk.length;
    if (total > limit) {
      throw new PdfContentLimitError('A stream inflates past the limit');
    }
    chunks.push(chunk);
  });
  // Two bytes of zlib header (CMF, FLG), then raw deflate; the Adler-32 tail is not checked.
  const zlib =
    data.length >= 2 &&
    ((data[0] ?? 0) & 0x0f) === 8 &&
    (((data[0] ?? 0) << 8) | (data[1] ?? 0)) % 31 === 0;
  const body = zlib ? data.subarray(2) : data;
  try {
    for (let at = 0; at < body.length; at += INFLATE_STEP) {
      const end = Math.min(body.length, at + INFLATE_STEP);
      inflater.push(body.subarray(at, end), end === body.length);
    }
  } catch (error) {
    if (error instanceof PdfContentLimitError || total === 0) {
      throw error;
    }
  }
  return joinChunks(chunks, total);
}

/**
 * The decoded bytes of a stream (Flate, LZW, ASCII85, ASCIIHex, RunLength), at most `limit`.
 * A first Flate stage is inflated with a ceiling before anything else decodes the stream.
 * @throws PdfContentLimitError when the stream decodes past the limit.
 */
export function decodedBytes(stream: PDFStream, limit: number = MAX_STREAM_BYTES): Uint8Array {
  let bytes: Uint8Array;
  if (stream instanceof PDFRawStream) {
    const filters = filtersOf(stream);
    if (filters[0] === 'FlateDecode') {
      const inflated = boundedInflate(stream.contents, limit);
      if (filters.length === 1 && stream.dict.get(PDFName.of('DecodeParms')) === undefined) {
        return inflated;
      }
    }
    bytes = decodePDFRawStream(stream).decode();
  } else if (stream instanceof PDFFlateStream) {
    bytes = stream.getUnencodedContents();
  } else {
    bytes = stream.getContents();
  }
  if (bytes.length > limit) {
    throw new PdfContentLimitError('A stream decodes past the limit');
  }
  return bytes;
}
