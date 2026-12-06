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

/** The decoded bytes of a stream (Flate, LZW, ASCII85, ASCIIHex, RunLength). */
export function decodedBytes(stream: PDFStream): Uint8Array {
  if (stream instanceof PDFRawStream) {
    return decodePDFRawStream(stream).decode();
  }
  if (stream instanceof PDFFlateStream) {
    return stream.getUnencodedContents();
  }
  return stream.getContents();
}
