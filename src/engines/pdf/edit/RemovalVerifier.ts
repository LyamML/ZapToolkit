import { PDFArray, PDFDocument, PDFName, PDFStream } from '@cantoo/pdf-lib';

import { ContentInterpreter } from '../content/ContentInterpreter';
import { ContentTokenizer } from '../content/ContentTokenizer';
import { centre, contains, type Rect } from '../content/Geometry';
import { PdfLibResources, pageResources } from '../content/PageContent';
import { decodedBytes, nameAt, resolve } from '../pdfObjects';
import { PdfGarbageCollector } from './PdfGarbageCollector';

/** Areas of a page whose text must be gone from the content the file had before. */
export interface RemovedArea {
  readonly page: number;
  readonly areas: readonly Rect[];
  /** The last content stream holds what Zap added (the new text): it is not checked. */
  readonly skipLastStream: boolean;
}

export type VerificationProblem = 'text-still-there' | 'several-revisions' | 'orphan-objects';

function countOf(haystack: Uint8Array, needle: Uint8Array): number {
  let count = 0;
  const first = needle[0];
  outer: for (
    let index = haystack.indexOf(first ?? 0);
    index >= 0 && index + needle.length <= haystack.length;
    index = haystack.indexOf(first ?? 0, index + 1)
  ) {
    for (let offset = 1; offset < needle.length; offset += 1) {
      if (haystack[index + offset] !== needle[offset]) {
        continue outer;
      }
    }
    count += 1;
  }
  return count;
}

const encoder = new TextEncoder();

/**
 * Checks a written file (spec § 6), on every real save and in tests:
 * - in each removed area, no glyph of the original content is drawn any more;
 * - the file has one revision only (one `startxref`, one `%%EOF`);
 * - no object is left that nothing points to.
 * Also finds byte sequences in the raw file and every decoded stream, for tests.
 */
export const RemovalVerifier = {
  async problems(
    bytes: Uint8Array,
    removed: readonly RemovedArea[],
  ): Promise<VerificationProblem[]> {
    const problems: VerificationProblem[] = [];
    if (
      countOf(bytes, encoder.encode('startxref')) !== 1 ||
      countOf(bytes, encoder.encode('%%EOF')) !== 1
    ) {
      problems.push('several-revisions');
    }
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    const orphans = PdfGarbageCollector.unreachable(document.context).filter((ref) => {
      const object = document.context.lookup(ref);
      const type =
        object instanceof PDFStream ? nameAt(document.context, object.dict, 'Type') : undefined;
      return type !== 'XRef' && type !== 'ObjStm';
    });
    if (orphans.length > 0) {
      problems.push('orphan-objects');
    }
    for (const { page: index, areas, skipLastStream } of removed) {
      if (areas.length === 0) {
        continue;
      }
      const page = document.getPage(index);
      const contents = resolve(document.context, page.node.get(PDFName.of('Contents')));
      const streams =
        contents instanceof PDFArray
          ? contents.asArray().map((item) => resolve(document.context, item))
          : [contents];
      const checked = (skipLastStream ? streams.slice(0, -1) : streams).filter(
        (stream): stream is PDFStream => stream instanceof PDFStream,
      );
      const operations = checked.flatMap((stream) => ContentTokenizer.parse(decodedBytes(stream)));
      const scan = ContentInterpreter.scan(
        operations,
        new PdfLibResources(document.context, pageResources(document.context, page), new Map()),
      );
      const left = scan.glyphs.some((glyph) =>
        areas.some((area) => contains(area, centre(glyph.box))),
      );
      if (left && !problems.includes('text-still-there')) {
        problems.push('text-still-there');
      }
    }
    return problems;
  },

  /** How many times the bytes appear in the raw file and in its decoded streams. */
  async occurrences(file: Uint8Array, needle: Uint8Array): Promise<number> {
    let count = countOf(file, needle);
    const document = await PDFDocument.load(file, { updateMetadata: false });
    for (const [, object] of document.context.enumerateIndirectObjects()) {
      if (object instanceof PDFStream) {
        try {
          count += countOf(decodedBytes(object), needle);
        } catch {
          // A stream pdf-lib cannot decode (an image): its raw bytes were searched above.
        }
      }
    }
    return count;
  },
};
