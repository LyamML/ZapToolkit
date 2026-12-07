import { PDFDict, PDFRef, type PDFDocument, type PDFPage } from '@cantoo/pdf-lib';

import { formatNumber as f } from '../content/ContentWriter';
import type { Point } from '../content/Geometry';
import { EmbeddedTrueType } from '../fonts/EmbeddedTrueType';
import { refusalOf, zapStyleFor, type ZapFamily, type ZapFontStyle } from '../fonts/FontChooser';
import { PdfFont } from '../fonts/PdfFont';
import type { FontSelection, TextStyle } from './EditPlan';
import { PdfEditError } from './PdfEditError';

/** Where the free fonts of Zap come from: the site in the browser, the test files in tests. */
export interface ZapFontSource {
  /** Liberation Sans, Serif or Mono in one of its four styles. */
  load(family: ZapFamily, bold: boolean, italic: boolean): Promise<Uint8Array>;
}

/** A text to draw, as the painter needs to know it before drawing. */
export interface PaintedText {
  readonly text: string;
  readonly style: TextStyle;
}

/** Line height of a multi-line text, as a share of its size. */
export const LINE_HEIGHT = 1.2;

const FAMILY_NAMES: Readonly<Record<ZapFamily, string>> = {
  sans: 'LiberationSans',
  serif: 'LiberationSerif',
  mono: 'LiberationMono',
};

/** PostScript name of a Liberation style, e.g. `LiberationSerif-BoldItalic`. */
export function liberationName(style: ZapFontStyle): string {
  const suffix = `${style.bold ? 'Bold' : ''}${style.italic ? 'Italic' : ''}`;
  return suffix === '' ? FAMILY_NAMES[style.family] : `${FAMILY_NAMES[style.family]}-${suffix}`;
}

function styleKey(style: ZapFontStyle): string {
  return `${style.family}/${String(style.bold)}/${String(style.italic)}`;
}

function hex(bytes: Uint8Array): string {
  return `<${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}>`;
}

interface Resolved {
  readonly ref: PDFRef;
  /** The hex string that writes a line in this font. */
  encode(line: string): string;
  /** Advance of a line, in thousandths of the text size. */
  width(line: string): number;
}

/**
 * Writes new text into a page (spec § 3 and § 4.5): in the font of the document when it still
 * has every glyph, else in the closest Liberation family (embedded, subset), or in Liberation
 * Sans when that family lacks a character. A character no font of Zap has stops the save.
 * Liberation is fetched only for the texts that end up in it.
 */
export class TextPainter {
  private readonly embedded = new Map<string, { font: EmbeddedTrueType; ref: PDFRef }>();
  private readonly loaded = new Map<string, Uint8Array>();
  private readonly resourceNames = new Map<string, string>();

  constructor(
    private readonly document: PDFDocument,
    private readonly fonts: Map<string, PdfFont>,
    private readonly source: ZapFontSource,
  ) {}

  /** Loads the Zap fonts the texts need, and only those; drawing itself is synchronous. */
  async prepare(texts: readonly PaintedText[]): Promise<void> {
    for (const { text, style } of texts) {
      const content = text.replaceAll('\n', '');
      const zap = this.zapStyleOf(style.font, content);
      if (zap === undefined) {
        continue;
      }
      const font = await this.load(zap);
      if (font.missing(content).length > 0 && zap.family !== 'sans') {
        await this.load({ ...zap, family: 'sans' });
      }
    }
  }

  /** Operators that draw the text, one line per `\n`, starting on the baseline at `origin`. */
  draw(page: PDFPage, text: string, origin: Point, angle: number, style: TextStyle): string {
    const lines = text.split('\n');
    const resolved = this.resolve(style.font, text);
    const name = this.resourceName(page, resolved.ref);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const [r, g, b] = style.colour;
    const parts = [
      'q BT',
      `${f(r)} ${f(g)} ${f(b)} rg`,
      `/${name} ${f(style.size)} Tf`,
      `${f(style.size * LINE_HEIGHT)} TL`,
      `${f(cos)} ${f(sin)} ${f(-sin)} ${f(cos)} ${f(origin.x)} ${f(origin.y)} Tm`,
    ];
    lines.forEach((line, index) => {
      if (index > 0) {
        parts.push('T*');
      }
      if (line !== '') {
        parts.push(`${resolved.encode(line)} Tj`);
      }
    });
    parts.push('ET Q');
    return parts.join('\n');
  }

  /** Length of the longest line of a text, in points, in the font it is drawn with. */
  width(text: string, style: TextStyle): number {
    const resolved = this.resolve(style.font, text);
    const lines = text.split('\n');
    return Math.max(0, ...lines.map((line) => (resolved.width(line) * style.size) / 1000));
  }

  /** Writes the subsets of the Liberation fonts used, once every text is drawn. */
  finish(): void {
    for (const { font, ref } of this.embedded.values()) {
      font.embed(this.document.context, ref);
    }
  }

  /** The font of the document with this key, read once. */
  documentFont(key: string): PdfFont | undefined {
    const known = this.fonts.get(key);
    if (known !== undefined) {
      return known;
    }
    const match = /^(\d+) (\d+) R$/.exec(key);
    if (match === null) {
      return undefined;
    }
    const ref = PDFRef.of(Number(match[1]), Number(match[2]));
    const dict = this.document.context.lookup(ref);
    if (!(dict instanceof PDFDict)) {
      return undefined;
    }
    const font = new PdfFont(this.document.context, dict, ref);
    this.fonts.set(key, font);
    return font;
  }

  /** The Zap style a text falls to, or `undefined` when the document font writes it. */
  private zapStyleOf(selection: FontSelection, content: string): ZapFontStyle | undefined {
    if (selection.kind === 'zap') {
      return { family: selection.family, bold: selection.bold, italic: selection.italic };
    }
    const font = this.documentFont(selection.fontKey);
    if (font === undefined) {
      return { family: 'sans', bold: false, italic: false };
    }
    if (font.ref !== undefined && refusalOf(font.facts) === undefined && font.encode(content).ok) {
      return undefined;
    }
    return zapStyleFor(font.facts);
  }

  private resolve(selection: FontSelection, text: string): Resolved {
    const content = text.replaceAll('\n', '');
    const zap = this.zapStyleOf(selection, content);
    if (zap === undefined) {
      const font = selection.kind === 'document' ? this.documentFont(selection.fontKey) : undefined;
      if (font?.ref !== undefined) {
        const ref = font.ref;
        return {
          ref,
          encode: (line) => {
            const result = font.encode(line);
            return result.ok ? hex(result.bytes) : '<>';
          },
          width: (line) => {
            const result = font.encode(line);
            return result.ok ? result.width : 0;
          },
        };
      }
    }
    const style = zap ?? { family: 'sans' as const, bold: false, italic: false };
    const candidates: ZapFontStyle[] =
      style.family === 'sans' ? [style] : [style, { ...style, family: 'sans' }];
    let missing: readonly string[] = [];
    for (const candidate of candidates) {
      const entry = this.embeddedFont(candidate);
      missing = entry.font.missing(content);
      if (missing.length === 0) {
        return {
          ref: entry.ref,
          encode: (line) => hex(entry.font.encode(line)),
          width: (line) => entry.font.width(line),
        };
      }
    }
    throw new PdfEditError('unsupported-character', 'No Zap font has this character', {
      character: missing[0] ?? '',
    });
  }

  private async load(style: ZapFontStyle): Promise<EmbeddedTrueType> {
    const key = styleKey(style);
    if (!this.loaded.has(key)) {
      try {
        this.loaded.set(key, await this.source.load(style.family, style.bold, style.italic));
      } catch (error) {
        throw new PdfEditError('font-unavailable', 'A Zap font could not be loaded', {
          cause: error,
        });
      }
    }
    return this.embeddedFont(style).font;
  }

  private embeddedFont(style: ZapFontStyle): { font: EmbeddedTrueType; ref: PDFRef } {
    const key = styleKey(style);
    let entry = this.embedded.get(key);
    if (entry === undefined) {
      const bytes = this.loaded.get(key);
      if (bytes === undefined) {
        throw new PdfEditError('font-unavailable', 'Zap font not loaded');
      }
      entry = {
        font: new EmbeddedTrueType(bytes, liberationName(style), style.italic, style.family),
        ref: this.document.context.nextRef(),
      };
      this.embedded.set(key, entry);
    }
    return entry;
  }

  private resourceName(page: PDFPage, ref: PDFRef): string {
    const key = `${page.ref.toString()}|${ref.toString()}`;
    let name = this.resourceNames.get(key);
    if (name === undefined) {
      name = page.node.newFontDictionary('Fe', ref).decodeText();
      this.resourceNames.set(key, name);
    }
    return name;
  }
}
