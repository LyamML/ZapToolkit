import { Font as StandardFontMetrics, type IFontNames } from '@cantoo/pdf-lib/standard-fonts';
import type { PDFRef } from '@cantoo/pdf-lib';
import { PDFArray, PDFDict, PDFName, PDFNumber, type PDFContext } from '@cantoo/pdf-lib';

import {
  arrayAt,
  decodedBytes,
  dictAt,
  nameAt,
  numberAt,
  numbersOf,
  resolve,
  streamAt,
} from '../pdfObjects';
import { cffGlyphs, type1Glyphs, type ProgramGlyphs } from './FontPrograms';
import { SimpleEncoding, type BaseEncodingName } from './SimpleEncoding';
import { ToUnicodeMap } from './ToUnicodeMap';
import { TrueTypeFont } from './TrueTypeFont';

/** What the font chooser needs to know of a font of the document (spec § 3). */
export interface FontFacts {
  /** The name without its subset tag (`ABCDEF+`). */
  readonly name: string;
  readonly embedded: boolean;
  /** Only part of the glyphs is embedded (`ABCDEF+` tag). */
  readonly subset: boolean;
  /** `OS/2.fsType`, when the program has one. */
  readonly fsType: number | undefined;
  readonly type3: boolean;
  /** Codes of this font cannot be written back (an unknown multi-byte CMap). */
  readonly unsupportedEncoding: boolean;
  readonly serif: boolean;
  readonly fixedPitch: boolean;
  readonly bold: boolean;
  readonly italic: boolean;
}

/** One character code read from a string of the content stream. */
export interface DecodedCode {
  readonly code: number;
  /** Byte range of the code in the string. */
  readonly start: number;
  readonly end: number;
  /** Advance in thousandths of the text size. */
  readonly width: number;
  /** The text of the code; empty when the font does not say. */
  readonly text: string;
  /** A one-byte code 32: word spacing (`Tw`) applies to it. */
  readonly wordSpace: boolean;
}

/** The codes of a text in this font, or the characters it has no glyph for. */
export type EncodeResult =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly width: number }
  | { readonly ok: false; readonly missing: readonly string[] };

const FIXED_PITCH = 1;
const SERIF = 2;
const SYMBOLIC = 4;
const ITALIC = 64;
const FORCE_BOLD = 1 << 18;

const STANDARD_ALIASES: Readonly<Record<string, IFontNames>> = {
  Arial: 'Helvetica',
  'Arial,Bold': 'Helvetica-Bold',
  'Arial,Italic': 'Helvetica-Oblique',
  'Arial,BoldItalic': 'Helvetica-BoldOblique',
  TimesNewRoman: 'Times-Roman',
  'TimesNewRoman,Bold': 'Times-Bold',
  'TimesNewRoman,Italic': 'Times-Italic',
  'TimesNewRoman,BoldItalic': 'Times-BoldItalic',
  CourierNew: 'Courier',
  'CourierNew,Bold': 'Courier-Bold',
};

const STANDARD_NAMES = new Set<string>([
  'Courier',
  'Courier-Bold',
  'Courier-Oblique',
  'Courier-BoldOblique',
  'Helvetica',
  'Helvetica-Bold',
  'Helvetica-Oblique',
  'Helvetica-BoldOblique',
  'Times-Roman',
  'Times-Bold',
  'Times-Italic',
  'Times-BoldItalic',
  'Symbol',
  'ZapfDingbats',
]);

/** One of the 14 standard fonts, whose metrics pdf-lib ships. */
function isStandardName(name: string): name is IFontNames {
  return STANDARD_NAMES.has(name);
}

function isWhiteText(text: string): boolean {
  return /^\s+$/u.test(text);
}

/** A `W` array may not give widths to more codes than this. */
const MAX_WIDTHS = 0x20000;

/** Splits a text into characters (code points), the unit codes are looked up by. */
export function charactersOf(text: string): string[] {
  return Array.from(text);
}

/**
 * A font of the document, read from its dictionary with pdf-lib: how to decode the bytes
 * of a text operator into codes, widths and text, and how to write a new text with the same
 * glyphs. Simple fonts (one byte per code) and Type 0 fonts with `Identity-H` are read in
 * full; other CMaps decode as two-byte codes and cannot be written back.
 */
export class PdfFont {
  readonly facts: FontFacts;
  /** Ascent and descent, in thousandths of the text size. */
  readonly ascent: number;
  readonly descent: number;
  /** Vertical writing (`Identity-V` or another `-V` CMap). */
  readonly vertical: boolean;
  /** The glyph boxes can be trusted (spec § 4.4); see `GlyphDecoder.reliable`. */
  readonly reliable: boolean;
  private readonly composite: boolean;
  /** Glyph names or CIDs of a Type 1 or CFF program, when it could be read. */
  private readonly glyphList: ProgramGlyphs | undefined;
  /** The font has a `Widths` (or `W`) array. */
  private readonly declaredWidths: boolean;
  private readonly toUnicode: ToUnicodeMap | undefined;
  private readonly encoding: SimpleEncoding | undefined;
  private readonly program: TrueTypeFont | undefined;
  private readonly widths = new Map<number, number>();
  private readonly defaultWidth: number;
  private readonly cidToGid: Uint8Array | undefined;
  private readonly standard: StandardFontMetrics | undefined;
  private readonly symbolic: boolean;
  /** Type 3 glyph space: widths are scaled by the font matrix. */
  private readonly widthScale: number;

  constructor(
    private readonly context: PDFContext,
    readonly dict: PDFDict,
    /** The reference of the font dictionary, when it has one. */
    readonly ref: PDFRef | undefined,
  ) {
    const subtype = nameAt(context, dict, 'Subtype') ?? 'Type1';
    this.composite = subtype === 'Type0';
    const descendant = this.composite
      ? (() => {
          const first = resolve(context, arrayAt(context, dict, 'DescendantFonts')?.get(0));
          return first instanceof PDFDict ? first : undefined;
        })()
      : undefined;
    const fontDict = descendant ?? dict;
    const descriptor = dictAt(context, fontDict, 'FontDescriptor');
    const baseFont =
      nameAt(context, dict, 'BaseFont') ?? nameAt(context, fontDict, 'BaseFont') ?? '';
    const flags = descriptor === undefined ? 0 : (numberAt(context, descriptor, 'Flags') ?? 0);
    this.symbolic = (flags & SYMBOLIC) !== 0;
    this.toUnicode = this.readToUnicode();
    this.program = descriptor === undefined ? undefined : this.readProgram(descriptor);
    this.glyphList =
      descriptor === undefined || this.program !== undefined
        ? undefined
        : this.readGlyphList(descriptor);
    const embedded =
      descriptor !== undefined &&
      ['FontFile', 'FontFile2', 'FontFile3'].some(
        (key) => streamAt(context, descriptor, key) !== undefined,
      );
    const matrix = numbersOf(context, arrayAt(context, dict, 'FontMatrix'));
    this.widthScale = subtype === 'Type3' && matrix[0] !== undefined ? matrix[0] * 1000 : 1;

    if (this.composite) {
      this.defaultWidth = numberAt(context, fontDict, 'DW') ?? 1000;
      this.declaredWidths = true;
      this.readCidWidths(fontDict);
      this.cidToGid = this.readCidToGid(fontDict);
      this.encoding = undefined;
      this.standard = undefined;
    } else {
      this.defaultWidth =
        descriptor === undefined ? 0 : (numberAt(context, descriptor, 'MissingWidth') ?? 0);
      this.declaredWidths = arrayAt(context, dict, 'Widths') !== undefined;
      this.readSimpleWidths();
      this.encoding = this.readEncoding(subtype, embedded);
      this.cidToGid = undefined;
      const standardName = STANDARD_ALIASES[baseFont] ?? baseFont;
      this.standard =
        !embedded && isStandardName(standardName)
          ? StandardFontMetrics.load(standardName)
          : undefined;
    }

    const encodingName = nameAt(context, dict, 'Encoding');
    this.vertical = this.composite && encodingName !== undefined && /-V$/.test(encodingName);
    const name = baseFont.replace(/^[A-Z]{6}\+/, '');
    const weight =
      descriptor === undefined ? undefined : numberAt(context, descriptor, 'FontWeight');
    const italicAngle =
      descriptor === undefined ? 0 : (numberAt(context, descriptor, 'ItalicAngle') ?? 0);
    this.facts = {
      name: name === '' ? 'Unnamed font' : name,
      embedded,
      subset: /^[A-Z]{6}\+/.test(baseFont),
      fsType: this.program?.fsType(),
      type3: subtype === 'Type3',
      unsupportedEncoding:
        this.composite && encodingName !== 'Identity-H' && encodingName !== 'Identity-V',
      serif:
        (flags & SERIF) !== 0 || /times|georgia|garamond|serif|minion|cambria|book/i.test(name),
      fixedPitch: (flags & FIXED_PITCH) !== 0 || /courier|mono|consol/i.test(name),
      bold:
        (flags & FORCE_BOLD) !== 0 ||
        (weight ?? 0) >= 600 ||
        /bold|black|heavy|semibold/i.test(name),
      italic: (flags & ITALIC) !== 0 || italicAngle !== 0 || /italic|oblique/i.test(name),
    };
    const ascent = descriptor === undefined ? undefined : numberAt(context, descriptor, 'Ascent');
    const descent = descriptor === undefined ? undefined : numberAt(context, descriptor, 'Descent');
    const diagonal = subtype !== 'Type3' || ((matrix[1] ?? 0) === 0 && (matrix[2] ?? 0) === 0);
    const widthsKnown =
      this.declaredWidths || this.standard !== undefined || this.program?.hasTable('hmtx') === true;
    this.reliable = widthsKnown && diagonal && !this.facts.unsupportedEncoding;
    const fromStandard = this.standard;
    this.ascent =
      ascent !== undefined && ascent > 0 ? ascent : (fromStandard?.Ascender ?? undefined) || 800;
    this.descent =
      descent !== undefined && descent < 0
        ? descent
        : (fromStandard?.Descender ?? undefined) || -200;
  }

  /** A stable key of the font within the document. */
  get key(): string {
    return this.ref === undefined ? `inline:${this.facts.name}` : this.ref.toString();
  }

  /** Reads the codes of a string of a text operator. */
  decode(bytes: Uint8Array): DecodedCode[] {
    const codes: DecodedCode[] = [];
    let offset = 0;
    while (offset < bytes.length) {
      const length = this.composite ? 2 : 1;
      const end = Math.min(bytes.length, offset + length);
      let code = 0;
      for (let index = offset; index < end; index += 1) {
        code = code * 256 + (bytes[index] ?? 0);
      }
      codes.push({
        code,
        start: offset,
        end,
        width: this.widthOf(code),
        text: this.textOf(code),
        wordSpace: !this.composite && code === 32,
      });
      offset = end;
    }
    return codes;
  }

  /** The text of a code: from the ToUnicode map, else from the encoding. */
  textOf(code: number): string {
    return this.toUnicode?.textOf(code) ?? this.encoding?.textOf(code) ?? '';
  }

  /** Advance of a code, in thousandths of the text size. */
  widthOf(code: number): number {
    const width = this.widths.get(code);
    if (width !== undefined) {
      return width * this.widthScale;
    }
    if (!this.declaredWidths && this.program?.hasTable('hmtx') === true) {
      // No `Widths`: the advance of the glyph in the program itself.
      const glyph = this.glyphIdOf(code, this.textOf(code));
      if (glyph !== undefined && glyph > 0) {
        return this.program.advanceWidth(glyph);
      }
    }
    if (this.standard !== undefined) {
      const glyph = this.encoding?.glyphName(code);
      const standardWidth = glyph === undefined ? undefined : this.standard.getWidthOfGlyph(glyph);
      if (typeof standardWidth === 'number') {
        return standardWidth;
      }
    }
    return this.defaultWidth * this.widthScale;
  }

  /**
   * The codes that write `text` with glyphs already in the font, or the characters that have
   * no glyph. No glyph is ever added to the font of the document.
   */
  encode(text: string): EncodeResult {
    const bytes: number[] = [];
    const missing: string[] = [];
    let width = 0;
    for (const character of charactersOf(text)) {
      // With a ToUnicode map, a character it does not list has no known code: guessing one
      // from the encoding could draw another glyph.
      const code =
        this.toUnicode !== undefined
          ? this.toUnicode.codeOf(character)
          : this.encoding?.codeOf(character);
      if (code === undefined || !this.hasGlyph(code, character)) {
        if (!missing.includes(character)) {
          missing.push(character);
        }
        continue;
      }
      width += this.widthOf(code);
      if (this.composite) {
        bytes.push((code >> 8) & 0xff, code & 0xff);
      } else {
        bytes.push(code & 0xff);
      }
    }
    if (missing.length > 0 || this.facts.unsupportedEncoding) {
      return { ok: false, missing: missing.length > 0 ? missing : charactersOf(text) };
    }
    return { ok: true, bytes: Uint8Array.from(bytes), width };
  }

  private hasGlyph(code: number, character: string): boolean {
    const white = isWhiteText(character);
    if (this.widthOf(code) <= 0 && !white) {
      return false;
    }
    if (this.program === undefined) {
      return this.inGlyphList(code);
    }
    const glyph = this.glyphIdOf(code, character);
    return glyph !== undefined && glyph > 0 && (white || this.program.hasOutline(glyph));
  }

  /**
   * Whether a Type 1 or CFF program has the glyph of a code. A program Zap cannot read only
   * vouches for the codes the PDF names itself (ToUnicode, `Differences`).
   */
  private inGlyphList(code: number): boolean {
    if (!this.facts.embedded) {
      return true;
    }
    const list = this.glyphList;
    if (list === undefined) {
      return (
        this.toUnicode?.textOf(code) !== undefined || this.encoding?.hasDifference(code) === true
      );
    }
    if (list.cids !== undefined) {
      return code > 0 && list.cids.has(code);
    }
    const explicit = this.dict.get(PDFName.of('Encoding')) !== undefined;
    const name = explicit
      ? this.encoding?.glyphName(code)
      : (list.encoding?.get(code) ?? this.encoding?.glyphName(code));
    return name !== undefined && name !== '.notdef' && list.names.has(name);
  }

  private glyphIdOf(code: number, character: string): number | undefined {
    const program = this.program;
    if (program === undefined) {
      return undefined;
    }
    if (this.composite) {
      if (this.cidToGid === undefined) {
        return code;
      }
      const at = code * 2;
      return at + 1 < this.cidToGid.length
        ? ((this.cidToGid[at] ?? 0) << 8) | (this.cidToGid[at + 1] ?? 0)
        : 0;
    }
    if (!program.hasTable('glyf')) {
      // OpenType CFF: glyphs are named, not mapped by code; trust the width and the text.
      return 1;
    }
    const symbol = program.symbolCmap();
    const fromSymbol = symbol.get(0xf000 + code) ?? symbol.get(code);
    const fromUnicode = this.symbolic
      ? undefined
      : program.unicodeCmap().get(character.codePointAt(0) ?? 0);
    return fromUnicode ?? fromSymbol ?? program.macCmap().get(code);
  }

  private readToUnicode(): ToUnicodeMap | undefined {
    const stream = streamAt(this.context, this.dict, 'ToUnicode');
    if (stream === undefined) {
      return undefined;
    }
    try {
      return ToUnicodeMap.parse(decodedBytes(stream));
    } catch {
      return undefined;
    }
  }

  private readProgram(descriptor: PDFDict): TrueTypeFont | undefined {
    const fontFile2 = streamAt(this.context, descriptor, 'FontFile2');
    const fontFile3 = streamAt(this.context, descriptor, 'FontFile3');
    const stream =
      fontFile2 ??
      (fontFile3 !== undefined && nameAt(this.context, fontFile3.dict, 'Subtype') === 'OpenType'
        ? fontFile3
        : undefined);
    if (stream === undefined) {
      return undefined;
    }
    try {
      return new TrueTypeFont(decodedBytes(stream));
    } catch {
      return undefined;
    }
  }

  private readGlyphList(descriptor: PDFDict): ProgramGlyphs | undefined {
    try {
      const type1 = streamAt(this.context, descriptor, 'FontFile');
      if (type1 !== undefined) {
        return type1Glyphs(decodedBytes(type1), numberAt(this.context, type1.dict, 'Length1'));
      }
      const cff = streamAt(this.context, descriptor, 'FontFile3');
      return cff === undefined ? undefined : cffGlyphs(decodedBytes(cff));
    } catch {
      return undefined;
    }
  }

  private readSimpleWidths(): void {
    const first = numberAt(this.context, this.dict, 'FirstChar') ?? 0;
    numbersOf(this.context, arrayAt(this.context, this.dict, 'Widths')).forEach((width, index) => {
      this.widths.set(first + index, width);
    });
  }

  private readCidWidths(fontDict: PDFDict): void {
    const array = arrayAt(this.context, fontDict, 'W');
    if (array === undefined) {
      return;
    }
    const items = array.asArray().map((item) => resolve(this.context, item));
    let index = 0;
    while (index < items.length && this.widths.size < MAX_WIDTHS) {
      const start = items[index];
      const next = items[index + 1];
      if (!(start instanceof PDFNumber)) {
        break;
      }
      const first = start.asNumber();
      if (next instanceof PDFArray) {
        numbersOf(this.context, next)
          .slice(0, MAX_WIDTHS)
          .forEach((width, offset) => {
            this.widths.set(first + offset, width);
          });
        index += 2;
      } else {
        const widthItem = items[index + 2];
        const last = Math.min(
          next instanceof PDFNumber ? next.asNumber() : first,
          first + 0xffff,
          first + MAX_WIDTHS - this.widths.size,
        );
        const width = widthItem instanceof PDFNumber ? widthItem.asNumber() : this.defaultWidth;
        for (let code = first; code <= last; code += 1) {
          this.widths.set(code, width);
        }
        index += 3;
      }
    }
  }

  private readCidToGid(fontDict: PDFDict): Uint8Array | undefined {
    const stream = streamAt(this.context, fontDict, 'CIDToGIDMap');
    return stream === undefined ? undefined : decodedBytes(stream);
  }

  private readEncoding(subtype: string, embedded: boolean): SimpleEncoding {
    const value = resolve(this.context, this.dict.get(PDFName.of('Encoding')));
    const fallback: BaseEncodingName =
      subtype === 'TrueType' && !embedded ? 'WinAnsiEncoding' : 'StandardEncoding';
    if (value instanceof PDFName) {
      return new SimpleEncoding(asBase(value.decodeText()) ?? fallback);
    }
    if (value instanceof PDFDict) {
      const base = asBase(nameAt(this.context, value, 'BaseEncoding') ?? '') ?? fallback;
      const differences = new Map<number, string>();
      let code = 0;
      for (const item of arrayAt(this.context, value, 'Differences')?.asArray() ?? []) {
        const entry = resolve(this.context, item);
        if (entry instanceof PDFName) {
          differences.set(code, entry.decodeText());
          code += 1;
        } else if (entry instanceof PDFNumber) {
          code = entry.asNumber();
        }
      }
      return new SimpleEncoding(base, differences);
    }
    return new SimpleEncoding(fallback);
  }
}

function asBase(name: string): BaseEncodingName | undefined {
  return name === 'WinAnsiEncoding' || name === 'MacRomanEncoding' || name === 'StandardEncoding'
    ? name
    : undefined;
}
