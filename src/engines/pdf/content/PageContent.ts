import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFPage,
} from '@cantoo/pdf-lib';

import { PdfFont } from '../fonts/PdfFont';
import {
  arrayAt,
  decodedBytes,
  dictAt,
  MAX_STREAM_BYTES,
  nameAt,
  numbersOf,
  resolve,
} from '../pdfObjects';
import { ContentBudget } from './ContentBudget';
import type { ContentOperation } from './ContentOperand';
import {
  ContentInterpreter,
  type ContentResources,
  type ContentScan,
  type XObjectEntry,
} from './ContentInterpreter';
import { ContentTokenizer } from './ContentTokenizer';
import type { Matrix } from './Geometry';

/** The decoded bytes of a stream, charged to the budget of the page. */
function budgetedBytes(stream: PDFStream, budget: ContentBudget): Uint8Array {
  const bytes = decodedBytes(stream, Math.min(MAX_STREAM_BYTES, Math.max(0, budget.bytesLeft)));
  budget.spendBytes(bytes.length);
  return bytes;
}

/** The content streams of a page, joined: operators may run from one stream to the next. */
export function pageContentBytes(
  context: PDFContext,
  page: PDFPage,
  budget: ContentBudget = new ContentBudget(),
): Uint8Array {
  const contents = resolve(context, page.node.get(PDFName.of('Contents')));
  const streams: PDFStream[] = [];
  if (contents instanceof PDFStream) {
    streams.push(contents);
  } else if (contents instanceof PDFArray) {
    for (const item of contents.asArray()) {
      const stream = resolve(context, item);
      if (stream instanceof PDFStream) {
        streams.push(stream);
      }
    }
  }
  const parts = streams.map((stream) => budgetedBytes(stream, budget));
  const total = parts.reduce((sum, part) => sum + part.length + 1, 0);
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    joined[offset + part.length] = 0x0a;
    offset += part.length + 1;
  }
  return joined;
}

/** The resources of a page, inherited from the page tree when the page has none. */
export function pageResources(context: PDFContext, page: PDFPage): PDFDict | undefined {
  const value = resolve(context, page.node.Resources());
  return value instanceof PDFDict ? value : undefined;
}

/**
 * Reads the fonts and XObjects of a resource dictionary for the interpreter. Fonts are read
 * once per document (shared cache), whatever the page or the XObject that uses them.
 */
export class PdfLibResources implements ContentResources {
  constructor(
    private readonly context: PDFContext,
    private readonly dict: PDFDict | undefined,
    private readonly fonts: Map<string, PdfFont>,
    private readonly budget: ContentBudget = new ContentBudget(),
    /** Form XObjects already read during this scan: one drawn many times is parsed once. */
    private readonly forms: Map<string, readonly ContentOperation[]> = new Map(),
  ) {}

  font(name: string): PdfFont | undefined {
    const fonts = this.dict === undefined ? undefined : dictAt(this.context, this.dict, 'Font');
    const raw = fonts?.get(PDFName.of(name));
    const dict = resolve(this.context, raw);
    if (!(dict instanceof PDFDict)) {
      return undefined;
    }
    const ref = raw instanceof PDFRef ? raw : undefined;
    const key = ref?.toString() ?? `${name}@${String(this.fonts.size)}`;
    let font = this.fonts.get(key);
    if (font === undefined) {
      font = new PdfFont(this.context, dict, ref);
      this.fonts.set(key, font);
    }
    return font;
  }

  xObject(name: string): XObjectEntry | undefined {
    const xObjects =
      this.dict === undefined ? undefined : dictAt(this.context, this.dict, 'XObject');
    const raw = xObjects?.get(PDFName.of(name));
    const stream = resolve(this.context, raw);
    if (!(stream instanceof PDFStream)) {
      return undefined;
    }
    const key = raw instanceof PDFRef ? raw.toString() : `inline-xobject:${name}`;
    const subtype = nameAt(this.context, stream.dict, 'Subtype');
    if (subtype === 'Image') {
      return { kind: 'image', key };
    }
    if (subtype !== 'Form') {
      return undefined;
    }
    const numbers = numbersOf(this.context, arrayAt(this.context, stream.dict, 'Matrix'));
    const matrix: Matrix =
      numbers.length === 6
        ? [
            numbers[0] ?? 1,
            numbers[1] ?? 0,
            numbers[2] ?? 0,
            numbers[3] ?? 1,
            numbers[4] ?? 0,
            numbers[5] ?? 0,
          ]
        : [1, 0, 0, 1, 0, 0];
    let operations = this.forms.get(key);
    if (operations === undefined) {
      const bytes = budgetedBytes(stream, this.budget);
      try {
        operations = ContentTokenizer.parse(bytes);
      } catch {
        operations = [];
      }
      this.forms.set(key, operations);
    }
    const own = dictAt(this.context, stream.dict, 'Resources');
    return {
      kind: 'form',
      key,
      operations,
      matrix,
      resources: new PdfLibResources(
        this.context,
        own ?? this.dict,
        this.fonts,
        this.budget,
        this.forms,
      ),
    };
  }
}

/** Reads and scans one page: its operations, glyphs and images. */
export function scanPage(
  context: PDFContext,
  page: PDFPage,
  fonts: Map<string, PdfFont> = new Map(),
): { readonly operations: readonly ContentOperation[]; readonly scan: ContentScan } {
  const budget = new ContentBudget();
  const operations = ContentTokenizer.parse(pageContentBytes(context, page, budget));
  const resources = new PdfLibResources(context, pageResources(context, page), fonts, budget);
  return { operations, scan: ContentInterpreter.scan(operations, resources, budget) };
}
