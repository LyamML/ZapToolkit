import { PDFHexString, type PDFContext, type PDFRef } from '@cantoo/pdf-lib';

import { charactersOf } from './PdfFont';
import { TrueTypeFont } from './TrueTypeFont';

const FLAG_NONSYMBOLIC = 32;
const FLAG_ITALIC = 64;
const FLAG_FIXED_PITCH = 1;
const FLAG_SERIF = 2;
const TOUNICODE_CHUNK = 100;

function hex4(value: number): string {
  return value.toString(16).toUpperCase().padStart(4, '0');
}

function utf16Hex(text: string): string {
  let out = '';
  for (let index = 0; index < text.length; index += 1) {
    out += hex4(text.charCodeAt(index));
  }
  return out;
}

/** A subset tag (`ABCDEF+`) that depends only on the glyphs kept. */
function subsetTag(glyphs: readonly number[]): string {
  let hash = 2166136261;
  for (const glyph of glyphs) {
    hash = Math.imul(hash ^ glyph, 16777619) >>> 0;
  }
  let tag = '';
  for (let index = 0; index < 6; index += 1) {
    tag += String.fromCharCode(65 + (hash % 26));
    hash = Math.floor(hash / 26) + index * 7919;
  }
  return tag;
}

/**
 * A free TrueType font of Zap (Liberation, SIL OFL) written into a PDF as a Type 0 font with
 * `Identity-H`: codes are glyph ids, so every glyph of the font can be used, and only the
 * glyphs used are embedded (the others are emptied). Comes with a ToUnicode map, so the text
 * stays searchable and can be copied.
 */
export class EmbeddedTrueType {
  private readonly program: TrueTypeFont;
  /** Glyph id to the text it writes, for the ToUnicode map. */
  private readonly used = new Map<number, string>();

  constructor(
    bytes: Uint8Array,
    /** PostScript name of the font, e.g. `LiberationSans-Bold`. */
    private readonly postScriptName: string,
    private readonly italic = false,
    /** Descriptor flags: a reader without the font picks a look-alike from them. */
    private readonly family: 'sans' | 'serif' | 'mono' = 'sans',
  ) {
    this.program = new TrueTypeFont(bytes);
  }

  /** Characters of the text the font has no glyph for. */
  missing(text: string): string[] {
    const missing: string[] = [];
    for (const character of charactersOf(text)) {
      if (this.glyphOf(character) === undefined && !missing.includes(character)) {
        missing.push(character);
      }
    }
    return missing;
  }

  /** Codes of the text (two bytes per glyph); its glyphs are kept in the subset. */
  encode(text: string): Uint8Array {
    const bytes: number[] = [];
    for (const character of charactersOf(text)) {
      const glyph = this.glyphOf(character) ?? 0;
      if (glyph !== 0 && !this.used.has(glyph)) {
        this.used.set(glyph, character);
      }
      bytes.push(glyph >> 8, glyph & 0xff);
    }
    return Uint8Array.from(bytes);
  }

  /** Advance of the text, in thousandths of the text size. */
  width(text: string): number {
    let width = 0;
    for (const character of charactersOf(text)) {
      width += this.program.advanceWidth(this.glyphOf(character) ?? 0);
    }
    return width;
  }

  verticalMetrics(): { readonly ascent: number; readonly descent: number } {
    return this.program.verticalMetrics();
  }

  /** Writes the font into the document, at a reference reserved earlier. */
  embed(context: PDFContext, ref: PDFRef): void {
    const glyphs = [...this.used.keys()].sort((a, b) => a - b);
    const name = `${subsetTag(glyphs)}+${this.postScriptName}`;
    const fontFile = context.flateStream(this.program.subset(glyphs), {});
    const { ascent, descent } = this.program.verticalMetrics();
    const descriptor = context.obj({
      Type: 'FontDescriptor',
      FontName: name,
      Flags:
        FLAG_NONSYMBOLIC |
        (this.italic ? FLAG_ITALIC : 0) |
        (this.family === 'serif' ? FLAG_SERIF : 0) |
        (this.family === 'mono' ? FLAG_FIXED_PITCH : 0),
      FontBBox: [-600, Math.round(descent), 2000, Math.round(ascent)],
      ItalicAngle: this.italic ? -12 : 0,
      Ascent: Math.round(ascent),
      Descent: Math.round(descent),
      CapHeight: Math.round(ascent * 0.8),
      StemV: 80,
      FontFile2: context.register(fontFile),
    });
    const widths: (number | number[])[] = [];
    for (const glyph of glyphs) {
      widths.push(glyph, [Math.round(this.program.advanceWidth(glyph))]);
    }
    const cidFont = context.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: name,
      CIDSystemInfo: {
        Registry: PDFHexString.fromText('Adobe'),
        Ordering: PDFHexString.fromText('Identity'),
        Supplement: 0,
      },
      FontDescriptor: context.register(descriptor),
      W: widths,
      CIDToGIDMap: 'Identity',
    });
    const toUnicode = context.flateStream(this.toUnicodeMap(glyphs), {});
    const font = context.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: name,
      Encoding: 'Identity-H',
      DescendantFonts: [context.register(cidFont)],
      ToUnicode: context.register(toUnicode),
    });
    context.assign(ref, font);
  }

  private glyphOf(character: string): number | undefined {
    const glyph = this.program.unicodeCmap().get(character.codePointAt(0) ?? 0);
    if (glyph === undefined || glyph === 0) {
      return undefined;
    }
    return /^\s$/u.test(character) || this.program.hasOutline(glyph) ? glyph : undefined;
  }

  private toUnicodeMap(glyphs: readonly number[]): string {
    const lines = [
      '/CIDInit /ProcSet findresource begin',
      '12 dict begin',
      'begincmap',
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
      '/CMapName /Adobe-Identity-UCS def',
      '/CMapType 2 def',
      '1 begincodespacerange',
      '<0000> <FFFF>',
      'endcodespacerange',
    ];
    for (let start = 0; start < glyphs.length; start += TOUNICODE_CHUNK) {
      const chunk = glyphs.slice(start, start + TOUNICODE_CHUNK);
      lines.push(`${String(chunk.length)} beginbfchar`);
      for (const glyph of chunk) {
        lines.push(`<${hex4(glyph)}> <${utf16Hex(this.used.get(glyph) ?? '')}>`);
      }
      lines.push('endbfchar');
    }
    lines.push('endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end');
    return lines.join('\n');
  }
}
