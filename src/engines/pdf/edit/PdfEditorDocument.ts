import {
  EncryptedPDFError,
  PDFArray,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFSignature,
  PDFTextField,
  type PDFField,
} from '@cantoo/pdf-lib';

import { scanPage } from '../content/PageContent';
import { layoutText, type TextLine, type TextWord } from '../content/TextLayout';
import { refusalOf, zapStyleFor, type FallbackReason, type ZapFamily } from '../fonts/FontChooser';
import { PdfFont } from '../fonts/PdfFont';
import { dictAt, resolve } from '../pdfObjects';
import { PdfError } from '../PdfError';
import { PdfSignature } from '../PdfSignature';
import { union, type Rect } from '../content/Geometry';
import type { FieldValue, FontSelection } from './EditPlan';

/** Limits of the editor (spec § 5): one PDF at a time. */
export const EDITOR_LIMITS = { fileBytes: 100 * 1024 * 1024, pages: 500 } as const;

export type FontStatus = 'reusable' | FallbackReason;

/** A font of the document, as the "Document" panel lists it. */
export interface FontSummary {
  readonly key: string;
  readonly name: string;
  readonly subset: boolean;
  readonly status: FontStatus;
  /** The Zap family a new text falls back to. */
  readonly family: ZapFamily;
  readonly bold: boolean;
  readonly italic: boolean;
}

export type FieldKind = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'list' | 'other';

export interface FieldSummary {
  readonly name: string;
  readonly kind: FieldKind;
  readonly value: FieldValue;
  readonly options: readonly string[];
  readonly multiline: boolean;
  readonly readOnly: boolean;
  /** Where its widgets are, to tint them on the page. */
  readonly widgets: readonly { readonly page: number; readonly rect: Rect }[];
}

export interface DocumentSummary {
  readonly pageCount: number;
  readonly fonts: readonly FontSummary[];
  readonly fields: readonly FieldSummary[];
  /** An XFA form: Zap cannot fill it (E4). */
  readonly xfa: boolean;
  /** A digital signature that any change will break (E8). */
  readonly signed: boolean;
}

/** A word on a page, with what the editor needs to replace it. */
export interface EditorWord extends TextWord {
  /** False for a font Zap cannot write back (Type 3, unknown encoding) or a word without text (E6). */
  readonly replaceable: boolean;
}

export interface PageText {
  readonly words: readonly EditorWord[];
  readonly lines: readonly TextLine[];
  /** The visible box of the page (crop box), in the space of the words. */
  readonly pageBox: Rect;
  /** No visible text, but images: a scanned page (E5). */
  readonly scanned: boolean;
}

/** How a text will be written (spec § 3.3): in the font asked for, or in a Zap font. */
export type FontCheck =
  | { readonly kind: 'document' }
  | {
      readonly kind: 'zap';
      readonly family: ZapFamily;
      readonly bold: boolean;
      readonly italic: boolean;
      /** Why the document font is not used; `undefined` when a Zap font was asked for. */
      readonly reason: FallbackReason | undefined;
      /** Characters the document font lacks (`missing-glyph`). */
      readonly missing: readonly string[];
    }
  /** No font of Zap has these characters either (spec § 3.4). */
  | { readonly kind: 'impossible'; readonly missing: readonly string[] };

export interface SearchMatch {
  readonly page: number;
  readonly wordIds: readonly string[];
  readonly box: Rect;
}

const MAX_MATCHES = 1000;

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLocaleLowerCase();
}

function fieldKind(field: PDFField): FieldKind {
  if (field instanceof PDFTextField) {
    return 'text';
  }
  if (field instanceof PDFCheckBox) {
    return 'checkbox';
  }
  if (field instanceof PDFRadioGroup) {
    return 'radio';
  }
  if (field instanceof PDFDropdown) {
    return 'dropdown';
  }
  return field instanceof PDFOptionList ? 'list' : 'other';
}

function fieldValue(field: PDFField): FieldValue {
  if (field instanceof PDFTextField) {
    return field.getText() ?? '';
  }
  if (field instanceof PDFCheckBox) {
    return field.isChecked();
  }
  if (field instanceof PDFRadioGroup) {
    return field.getSelected() ?? '';
  }
  if (field instanceof PDFDropdown) {
    return field.getSelected()[0] ?? '';
  }
  return field instanceof PDFOptionList ? field.getSelected() : '';
}

function fieldOptions(field: PDFField): string[] {
  if (
    field instanceof PDFRadioGroup ||
    field instanceof PDFDropdown ||
    field instanceof PDFOptionList
  ) {
    return field.getOptions();
  }
  return [];
}

/**
 * Reads a PDF for the editor and the redaction tool (spec § 5): one file of 100 MB and 500
 * pages at most, readable and not encrypted.
 * @throws PdfError when the file is not a readable, unencrypted PDF within the limits.
 */
export async function loadWithinLimits(bytes: Uint8Array, name: string): Promise<PDFDocument> {
  if (bytes.length > EDITOR_LIMITS.fileBytes) {
    throw new PdfError('file-too-large', 'File over the editor limit', { fileName: name });
  }
  if (!PdfSignature.isPdf(bytes)) {
    throw new PdfError('not-a-pdf', 'No PDF signature in the first bytes', { fileName: name });
  }
  let document: PDFDocument;
  try {
    document = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    const code = error instanceof EncryptedPDFError ? 'encrypted' : 'unreadable';
    throw new PdfError(code, 'pdf-lib could not read the document', {
      fileName: name,
      cause: error,
    });
  }
  if (document.isEncrypted) {
    throw new PdfError('encrypted', 'The document is encrypted', { fileName: name });
  }
  let count: number;
  try {
    count = document.getPageCount();
  } catch (error) {
    throw new PdfError('unreadable', 'The page tree cannot be read', {
      fileName: name,
      cause: error,
    });
  }
  if (count === 0) {
    throw new PdfError('unreadable', 'The document has no page', { fileName: name });
  }
  if (count > EDITOR_LIMITS.pages) {
    throw new PdfError('too-many-pages', 'Too many pages for the editor', { fileName: name });
  }
  return document;
}

/**
 * The document the editor has open, inside the worker: what the panels show (fonts, form,
 * signature), the words of each page and the fonts a text will be written in. The file is
 * read with pdf-lib; pdf.js draws it on the page side.
 */
export class PdfEditorDocument {
  private readonly fonts = new Map<string, PdfFont>();
  private readonly texts = new Map<number, PageText>();

  private constructor(
    readonly bytes: Uint8Array,
    private readonly document: PDFDocument,
  ) {}

  /** @throws PdfError when the file is not a readable, unencrypted PDF within the limits. */
  static async open(bytes: Uint8Array, name: string): Promise<PdfEditorDocument> {
    return new PdfEditorDocument(bytes, await loadWithinLimits(bytes, name));
  }

  summary(): DocumentSummary {
    const acroForm = dictAt(this.document.context, this.document.catalog, 'AcroForm');
    const xfa = acroForm?.get(PDFName.of('XFA')) !== undefined;
    const fields = xfa ? [] : this.fields();
    const signed = this.document
      .getForm()
      .getFields()
      .some(
        (field) =>
          field instanceof PDFSignature && field.acroField.dict.get(PDFName.of('V')) !== undefined,
      );
    return { pageCount: this.document.getPageCount(), fonts: this.fontList(), fields, xfa, signed };
  }

  /** The words of a page, read once. */
  text(page: number): PageText {
    const known = this.texts.get(page);
    if (known !== undefined) {
      return known;
    }
    const pdfPage = this.document.getPage(page);
    const { scan } = scanPage(this.document.context, pdfPage, this.fonts);
    const visible = scan.glyphs.filter((glyph) => !glyph.invisible && glyph.text !== '');
    const layout = layoutText(visible);
    const words = layout.words.map((word) => {
      const facts = this.fonts.get(word.fontKey)?.facts;
      const font = this.fonts.get(word.fontKey);
      const replaceable =
        facts !== undefined &&
        !facts.type3 &&
        !facts.unsupportedEncoding &&
        font?.vertical !== true &&
        word.text.trim() !== '';
      return { ...word, replaceable };
    });
    const crop = pdfPage.getCropBox();
    const text: PageText = {
      words,
      lines: layout.lines,
      pageBox: { x0: crop.x, y0: crop.y, x1: crop.x + crop.width, y1: crop.y + crop.height },
      scanned: visible.length === 0 && scan.images.length > 0,
    };
    this.texts.set(page, text);
    return text;
  }

  /** Occurrences of a text in the whole document, word by word, accents and case ignored. */
  search(query: string): SearchMatch[] {
    const wanted = fold(query.trim());
    const matches: SearchMatch[] = [];
    if (wanted === '') {
      return matches;
    }
    for (
      let page = 0;
      page < this.document.getPageCount() && matches.length < MAX_MATCHES;
      page += 1
    ) {
      const { words, lines } = this.text(page);
      const byId = new Map(words.map((word) => [word.id, word]));
      for (const line of lines) {
        // The line as one folded text, with the word each character comes from.
        const lineWords = line.wordIds.flatMap((id) => byId.get(id) ?? []);
        const owners: number[] = [];
        let joined = '';
        lineWords.forEach((word, index) => {
          const piece = (index === 0 ? '' : ' ') + fold(word.text);
          joined += piece;
          for (let char = 0; char < piece.length; char += 1) {
            owners.push(index);
          }
        });
        for (
          let at = joined.indexOf(wanted);
          at >= 0 && matches.length < MAX_MATCHES;
          at = joined.indexOf(wanted, at + wanted.length)
        ) {
          const found = lineWords.slice(owners[at] ?? 0, (owners[at + wanted.length - 1] ?? 0) + 1);
          matches.push({
            page,
            wordIds: found.map((word) => word.id),
            box: found.map((word) => word.box).reduce(union),
          });
        }
      }
    }
    return matches;
  }

  /**
   * The font a text will be written in (spec § 3.1), and the characters in the way.
   * `zapMissing` gives the characters a Liberation family has no glyph for. A family that
   * lacks one gives way to Liberation Sans, and the answer names the family really used.
   */
  check(
    selection: FontSelection,
    text: string,
    zapMissing: (family: ZapFamily, text: string) => readonly string[],
  ): FontCheck {
    const content = text.replace(/[\r\n]/g, '');
    let fallback: { family: ZapFamily; bold: boolean; italic: boolean };
    let reason: FallbackReason | undefined;
    let missing: readonly string[] = [];
    if (selection.kind === 'document') {
      const font = this.font(selection.fontKey);
      if (font === undefined) {
        fallback = { family: 'sans', bold: false, italic: false };
        reason = 'unsupported';
      } else {
        const refusal = refusalOf(font.facts);
        const encoded = refusal === undefined ? font.encode(content) : undefined;
        if (encoded?.ok === true) {
          return { kind: 'document' };
        }
        fallback = zapStyleFor(font.facts);
        reason = refusal ?? 'missing-glyph';
        missing = encoded?.ok === false ? encoded.missing : [];
      }
    } else {
      fallback = { family: selection.family, bold: selection.bold, italic: selection.italic };
    }
    const lacking = zapMissing(fallback.family, content);
    if (lacking.length === 0) {
      return { kind: 'zap', ...fallback, reason, missing };
    }
    const impossible = fallback.family === 'sans' ? lacking : zapMissing('sans', content);
    if (impossible.length > 0) {
      return { kind: 'impossible', missing: impossible };
    }
    return { kind: 'zap', ...fallback, family: 'sans', reason, missing };
  }

  private font(key: string): PdfFont | undefined {
    const known = this.fonts.get(key);
    if (known !== undefined) {
      return known;
    }
    const match = /^(\d+) (\d+) R$/.exec(key);
    const ref = match === null ? undefined : PDFRef.of(Number(match[1]), Number(match[2]));
    const dict = ref === undefined ? undefined : this.document.context.lookup(ref);
    if (!(dict instanceof PDFDict)) {
      return undefined;
    }
    const font = new PdfFont(this.document.context, dict, ref);
    this.fonts.set(key, font);
    return font;
  }

  /** The fonts of the page resources (and of their form XObjects, one level down). */
  private fontList(): FontSummary[] {
    const context = this.document.context;
    const seen = new Map<string, FontSummary>();
    const visit = (resources: PDFDict | undefined, depth: number): void => {
      const fonts = resources === undefined ? undefined : dictAt(context, resources, 'Font');
      for (const value of fonts?.values() ?? []) {
        if (value instanceof PDFRef && !seen.has(value.toString())) {
          const font = this.font(value.toString());
          if (font !== undefined) {
            const style = zapStyleFor(font.facts);
            seen.set(font.key, {
              key: font.key,
              name: font.facts.name,
              subset: font.facts.subset,
              status: refusalOf(font.facts) ?? 'reusable',
              family: style.family,
              bold: style.bold,
              italic: style.italic,
            });
          }
        }
      }
      const xObjects =
        resources === undefined || depth > 1 ? undefined : dictAt(context, resources, 'XObject');
      for (const value of xObjects?.values() ?? []) {
        const stream = resolve(context, value);
        if (stream !== undefined && 'dict' in stream && stream.dict instanceof PDFDict) {
          visit(dictAt(context, stream.dict, 'Resources'), depth + 1);
        }
      }
    };
    for (const page of this.document.getPages()) {
      visit(page.node.Resources(), 0);
    }
    return [...seen.values()];
  }

  private fields(): FieldSummary[] {
    const context = this.document.context;
    const pageOf = new Map<PDFDict, number>();
    this.document.getPages().forEach((page, index) => {
      const annots = page.node.lookup(PDFName.of('Annots'));
      for (const item of annots instanceof PDFArray ? annots.asArray() : []) {
        const widget = resolve(context, item);
        if (widget instanceof PDFDict) {
          pageOf.set(widget, index);
        }
      }
    });
    return this.document
      .getForm()
      .getFields()
      .filter((field) => !(field instanceof PDFSignature))
      .map((field) => ({
        name: field.getName(),
        kind: fieldKind(field),
        value: fieldValue(field),
        options: fieldOptions(field),
        multiline: field instanceof PDFTextField && field.isMultiline(),
        readOnly: field.isReadOnly(),
        widgets: field.acroField.getWidgets().flatMap((widget) => {
          const page = pageOf.get(widget.dict);
          const { x, y, width, height } = widget.getRectangle();
          return page === undefined
            ? []
            : [{ page, rect: { x0: x, y0: y, x1: x + width, y1: y + height } }];
        }),
      }));
  }
}
