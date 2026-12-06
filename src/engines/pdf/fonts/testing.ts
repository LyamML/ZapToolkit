import monoBold from '../../../../public/fonts/liberation/LiberationMono-Bold.ttf?inline';
import monoBoldItalic from '../../../../public/fonts/liberation/LiberationMono-BoldItalic.ttf?inline';
import monoItalic from '../../../../public/fonts/liberation/LiberationMono-Italic.ttf?inline';
import monoRegular from '../../../../public/fonts/liberation/LiberationMono-Regular.ttf?inline';
import sansBold from '../../../../public/fonts/liberation/LiberationSans-Bold.ttf?inline';
import sansBoldItalic from '../../../../public/fonts/liberation/LiberationSans-BoldItalic.ttf?inline';
import sansItalic from '../../../../public/fonts/liberation/LiberationSans-Italic.ttf?inline';
import sansRegular from '../../../../public/fonts/liberation/LiberationSans-Regular.ttf?inline';
import serifBold from '../../../../public/fonts/liberation/LiberationSerif-Bold.ttf?inline';
import serifBoldItalic from '../../../../public/fonts/liberation/LiberationSerif-BoldItalic.ttf?inline';
import serifItalic from '../../../../public/fonts/liberation/LiberationSerif-Italic.ttf?inline';
import serifRegular from '../../../../public/fonts/liberation/LiberationSerif-Regular.ttf?inline';
import type { ZapFontSource } from '../edit/TextPainter';
import type { ZapFamily } from './FontChooser';

const FILES: Readonly<Record<string, string>> = {
  'sans/false/false': sansRegular,
  'sans/true/false': sansBold,
  'sans/false/true': sansItalic,
  'sans/true/true': sansBoldItalic,
  'serif/false/false': serifRegular,
  'serif/true/false': serifBold,
  'serif/false/true': serifItalic,
  'serif/true/true': serifBoldItalic,
  'mono/false/false': monoRegular,
  'mono/true/false': monoBold,
  'mono/false/true': monoItalic,
  'mono/true/true': monoBoldItalic,
};

/** The bytes of a `data:` URL, as Vite gives `?inline` assets. */
function bytesOfDataUrl(url: string): Uint8Array {
  const binary = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Test helper: a Liberation font Zap serves, as raw bytes. */
export function liberation(family: ZapFamily, bold = false, italic = false): Uint8Array {
  return bytesOfDataUrl(FILES[`${family}/${String(bold)}/${String(italic)}`] ?? sansRegular);
}

/** Test helper: Liberation Sans. */
export function liberationSans(bold = false): Uint8Array {
  return liberation('sans', bold);
}

/** Test helper: the Zap fonts from the test files; `requests` lists the styles asked for. */
export function testFontSource(): ZapFontSource & { readonly requests: string[] } {
  const requests: string[] = [];
  return {
    requests,
    load(family, bold, italic) {
      requests.push(`${family}/${String(bold)}/${String(italic)}`);
      return Promise.resolve(liberation(family, bold, italic));
    },
  };
}

/** A copy of a TrueType font whose `OS/2.fsType` licence bits are replaced. */
export function withFsType(font: Uint8Array, fsType: number): Uint8Array {
  const copy = font.slice();
  const view = new DataView(copy.buffer);
  const count = view.getUint16(4);
  for (let index = 0; index < count; index += 1) {
    const record = 12 + index * 16;
    if (String.fromCharCode(...copy.subarray(record, record + 4)) === 'OS/2') {
      view.setUint16(view.getUint32(record + 8) + 8, fsType);
    }
  }
  return copy;
}

function cffIndex(items: readonly Uint8Array[]): number[] {
  if (items.length === 0) {
    return [0, 0];
  }
  const out = [items.length >> 8, items.length & 0xff, 2];
  let offset = 1;
  const offsets = [offset];
  for (const item of items) {
    offset += item.length;
    offsets.push(offset);
  }
  for (const value of offsets) {
    out.push(value >> 8, value & 0xff);
  }
  for (const item of items) {
    out.push(...item);
  }
  return out;
}

function int32(value: number): number[] {
  return [29, (value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

export interface CffOptions {
  /** Charset bytes (format byte first), or a predefined charset number. */
  readonly charset: number[] | number;
  readonly glyphs: number;
  readonly strings?: readonly string[];
  readonly encoding?: number[];
  readonly cid?: boolean;
  /** Top DICT bytes written first (other operators, other number forms). */
  readonly topExtra?: readonly number[];
}

/** Test helper: a minimal CFF program: header, Name, Top DICT, String, Global Subr, charset, CharStrings. */
export function cffProgram(options: CffOptions): Uint8Array {
  const strings = (options.strings ?? []).map((text) => new TextEncoder().encode(text));
  const topSize = (layout: {
    charset: number;
    charStrings: number;
    encoding: number;
  }): number[] => {
    const dict = [
      ...(options.topExtra ?? []),
      ...(options.cid === true ? [...int32(391), ...int32(392), 139, 12, 30] : []),
      ...int32(layout.charset),
      15,
      ...int32(layout.charStrings),
      17,
      ...(options.encoding === undefined ? [] : [...int32(layout.encoding), 16]),
    ];
    return dict;
  };
  const header = [1, 0, 4, 1];
  const name = cffIndex([new TextEncoder().encode('Test')]);
  const blank = { charset: 0, charStrings: 0, encoding: 0 };
  const topIndexSize = cffIndex([Uint8Array.from(topSize(blank))]).length;
  const stringIndex = cffIndex(strings);
  const start = header.length + name.length + topIndexSize + stringIndex.length + 2;
  const charsetBytes = typeof options.charset === 'number' ? [] : options.charset;
  const charset = typeof options.charset === 'number' ? options.charset : start;
  const encoding = start + charsetBytes.length;
  const encodingBytes = options.encoding ?? [];
  const charStrings = encoding + encodingBytes.length;
  const top = cffIndex([Uint8Array.from(topSize({ charset, charStrings, encoding }))]);
  const glyphs = cffIndex(Array.from({ length: options.glyphs }, () => Uint8Array.of(14)));
  return Uint8Array.from([
    ...header,
    ...name,
    ...top,
    ...stringIndex,
    0,
    0,
    ...charsetBytes,
    ...encodingBytes,
    ...glyphs,
  ]);
}
