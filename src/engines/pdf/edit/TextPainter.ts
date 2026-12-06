import { Encodings } from '@cantoo/pdf-lib/standard-fonts';
import {
  PDFDict,
  PDFRef,
  StandardFonts,
  type PDFDocument,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';

import { formatNumber as f } from '../content/ContentWriter';
import type { Point } from '../content/Geometry';
import { EmbeddedTrueType } from '../fonts/EmbeddedTrueType';
import { zapStyleFor, refusalOf } from '../fonts/FontChooser';
import { PdfFont, charactersOf } from '../fonts/PdfFont';
import type { FontSelection, TextStyle } from './EditPlan';
import { PdfEditError } from './PdfEditError';

/** Where the free fonts of Zap come from: the site in the browser, the test files in tests. */
export interface ZapFontSource {
  /** Liberation Sans in one of its four styles. */
  load(bold: boolean, italic: boolean): Promise<Uint8Array>;
}

/** Line height of a multi-line text, as a share of its size. */
export const LINE_HEIGHT = 1.2;

const STANDARD: Readonly<Record<string, StandardFonts>> = {
  'serif/false/false': StandardFonts.TimesRoman,
  'serif/true/false': StandardFonts.TimesRomanBold,
  'serif/false/true': StandardFonts.TimesRomanItalic,
  'serif/true/true': StandardFonts.TimesRomanBoldItalic,
  'mono/false/false': StandardFonts.Courier,
  'mono/true/false': StandardFonts.CourierBold,
  'mono/false/true': StandardFonts.CourierOblique,
  'mono/true/true': StandardFonts.CourierBoldOblique,
};

const SANS_NAMES: Readonly<Record<string, string>> = {
  'false/false': 'LiberationSans',
  'true/false': 'LiberationSans-Bold',
  'false/true': 'LiberationSans-Italic',
  'true/true': 'LiberationSans-BoldItalic',
};

export function winAnsiCovers(text: string): boolean {
  return charactersOf(text).every(
    (character) =>
      character === '\n' ||
      Encodings.WinAnsi.canEncodeUnicodeCodePoint(character.codePointAt(0) ?? 0),
  );
}

function hex(bytes: Uint8Array): string {
  return `<${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}>`;
}

interface Resolved {
  readonly ref: PDFRef;
  /** The hex string that writes a line in this font. */
  encode(line: string): string;
}

/**
 * Writes new text into a page (spec § 3 and § 4.5): in the font of the document when it
 * still has every glyph, else in Liberation Sans (embedded, subset), Times or Courier (the
 * standard fonts, for texts WinAnsi can write). A character no font of Zap has stops the save.
 */
export class TextPainter {
  private readonly sans = new Map<string, { font: EmbeddedTrueType; ref: PDFRef }>();
  private readonly standard = new Map<string, PDFFont>();
  private readonly sansBytes = new Map<string, Uint8Array>();
  private readonly resourceNames = new Map<string, string>();

  constructor(
    private readonly document: PDFDocument,
    private readonly fonts: Map<string, PdfFont>,
    private readonly source: ZapFontSource,
  ) {}

  /** Loads the Zap fonts the texts may need; drawing itself is synchronous. */
  async prepare(styles: readonly TextStyle[]): Promise<void> {
    const wanted = new Set<string>();
    for (const style of styles) {
      const selection = style.font;
      // Any text may end up in Liberation Sans: a document font may lack a glyph.
      const bold =
        selection.kind === 'zap'
          ? selection.bold
          : (this.documentFont(selection.fontKey)?.facts.bold ?? false);
      const italic =
        selection.kind === 'zap'
          ? selection.italic
          : (this.documentFont(selection.fontKey)?.facts.italic ?? false);
      wanted.add(`${String(bold)}/${String(italic)}`);
    }
    for (const key of wanted) {
      if (!this.sansBytes.has(key)) {
        const [bold, italic] = key.split('/').map((part) => part === 'true') as [boolean, boolean];
        try {
          this.sansBytes.set(key, await this.source.load(bold, italic));
        } catch (error) {
          throw new PdfEditError('font-unavailable', 'A Zap font could not be loaded', {
            cause: error,
          });
        }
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

  /** Writes the subsets of the Liberation fonts used, once every text is drawn. */
  finish(): void {
    for (const { font, ref } of this.sans.values()) {
      font.embed(this.document.context, ref);
    }
  }

  private resolve(selection: FontSelection, text: string): Resolved {
    const content = text.replaceAll('\n', '');
    if (selection.kind === 'document') {
      const font = this.documentFont(selection.fontKey);
      if (font?.ref !== undefined && refusalOf(font.facts) === undefined) {
        const encoded = font.encode(content);
        if (encoded.ok) {
          const ref = font.ref;
          return {
            ref,
            encode: (line) => {
              const result = font.encode(line);
              return result.ok ? hex(result.bytes) : '<>';
            },
          };
        }
      }
      const style =
        font === undefined
          ? { family: 'sans' as const, bold: false, italic: false }
          : zapStyleFor(font.facts);
      return this.resolve({ kind: 'zap', ...style }, text);
    }
    if (selection.family !== 'sans' && winAnsiCovers(content)) {
      const font = this.standardFont(selection.family, selection.bold, selection.italic);
      return { ref: font.ref, encode: (line) => font.encodeText(line).toString() };
    }
    const sans = this.sansFont(selection.bold, selection.italic);
    const missing = sans.font.missing(content);
    if (missing.length > 0) {
      throw new PdfEditError('unsupported-character', 'No Zap font has this character', {
        character: missing[0] ?? '',
      });
    }
    return { ref: sans.ref, encode: (line) => hex(sans.font.encode(line)) };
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

  private standardFont(family: 'serif' | 'mono', bold: boolean, italic: boolean): PDFFont {
    const key = `${family}/${String(bold)}/${String(italic)}`;
    let font = this.standard.get(key);
    if (font === undefined) {
      font = this.document.embedStandardFont(STANDARD[key] ?? StandardFonts.TimesRoman);
      this.standard.set(key, font);
    }
    return font;
  }

  private sansFont(bold: boolean, italic: boolean): { font: EmbeddedTrueType; ref: PDFRef } {
    const key = `${String(bold)}/${String(italic)}`;
    let entry = this.sans.get(key);
    if (entry === undefined) {
      const bytes = this.sansBytes.get(key);
      if (bytes === undefined) {
        throw new PdfEditError('font-unavailable', 'Zap font not loaded');
      }
      entry = {
        font: new EmbeddedTrueType(bytes, SANS_NAMES[key] ?? 'LiberationSans', italic),
        ref: this.document.context.nextRef(),
      };
      this.sans.set(key, entry);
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
