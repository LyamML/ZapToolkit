/**
 * Glyph lists of the Type 1 and CFF font programs embedded in a PDF, so a replacement never
 * writes a code whose glyph the subset left out (spec § 3.1). Only what that check needs is
 * read: glyph names (Type 1 `CharStrings`, CFF `charset`), CIDs of a CID-keyed CFF, and the
 * built-in encoding. Every read is bounded; a damaged program reads as `undefined`.
 */

/** What the editor knows of a font program's glyphs. */
export interface ProgramGlyphs {
  /** Glyph names (simple fonts). */
  readonly names: ReadonlySet<string>;
  /** CIDs of a CID-keyed CFF; `undefined` for a name-keyed program. */
  readonly cids: ReadonlySet<number> | undefined;
  /** The program's own encoding, code to glyph name, when it has a custom one. */
  readonly encoding: ReadonlyMap<number, string> | undefined;
}

/** A program may not declare more glyphs than this. */
const MAX_GLYPHS = 0x10000;

/** CFF standard strings (Adobe Technical Note 5176, appendix A): SIDs 0 to 390. */
const STANDARD_STRINGS = (
  '.notdef space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft ' +
  'parenright asterisk plus comma hyphen period slash zero one two three four five six ' +
  'seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K ' +
  'L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum ' +
  'underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar ' +
  'braceright asciitilde exclamdown cent sterling fraction yen florin section currency ' +
  'quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl endash ' +
  'dagger daggerdbl periodcentered paragraph bullet quotesinglbase quotedblbase ' +
  'quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex ' +
  'tilde macron breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash AE ' +
  'ordfeminine Lslash Oslash OE ordmasculine ae dotlessi lslash oslash oe germandbls ' +
  'onesuperior logicalnot mu trademark Eth onehalf plusminus Thorn onequarter divide ' +
  'brokenbar degree thorn threequarters twosuperior registered minus eth multiply ' +
  'threesuperior copyright Aacute Acircumflex Adieresis Agrave Aring Atilde Ccedilla ' +
  'Eacute Ecircumflex Edieresis Egrave Iacute Icircumflex Idieresis Igrave Ntilde Oacute ' +
  'Ocircumflex Odieresis Ograve Otilde Scaron Uacute Ucircumflex Udieresis Ugrave Yacute ' +
  'Ydieresis Zcaron aacute acircumflex adieresis agrave aring atilde ccedilla eacute ' +
  'ecircumflex edieresis egrave iacute icircumflex idieresis igrave ntilde oacute ' +
  'ocircumflex odieresis ograve otilde scaron uacute ucircumflex udieresis ugrave yacute ' +
  'ydieresis zcaron exclamsmall Hungarumlautsmall dollaroldstyle dollarsuperior ' +
  'ampersandsmall Acutesmall parenleftsuperior parenrightsuperior twodotenleader ' +
  'onedotenleader zerooldstyle oneoldstyle twooldstyle threeoldstyle fouroldstyle ' +
  'fiveoldstyle sixoldstyle sevenoldstyle eightoldstyle nineoldstyle commasuperior ' +
  'threequartersemdash periodsuperior questionsmall asuperior bsuperior centsuperior ' +
  'dsuperior esuperior isuperior lsuperior msuperior nsuperior osuperior rsuperior ' +
  'ssuperior tsuperior ff ffi ffl parenleftinferior parenrightinferior Circumflexsmall ' +
  'hyphensuperior Gravesmall Asmall Bsmall Csmall Dsmall Esmall Fsmall Gsmall Hsmall ' +
  'Ismall Jsmall Ksmall Lsmall Msmall Nsmall Osmall Psmall Qsmall Rsmall Ssmall Tsmall ' +
  'Usmall Vsmall Wsmall Xsmall Ysmall Zsmall colonmonetary onefitted rupiah Tildesmall ' +
  'exclamdownsmall centoldstyle Lslashsmall Scaronsmall Zcaronsmall Dieresissmall ' +
  'Brevesmall Caronsmall Dotaccentsmall Macronsmall figuredash hypheninferior Ogoneksmall ' +
  'Ringsmall Cedillasmall questiondownsmall oneeighth threeeighths fiveeighths ' +
  'seveneighths onethird twothirds zerosuperior foursuperior fivesuperior sixsuperior ' +
  'sevensuperior eightsuperior ninesuperior zeroinferior oneinferior twoinferior ' +
  'threeinferior fourinferior fiveinferior sixinferior seveninferior eightinferior ' +
  'nineinferior centinferior dollarinferior periodinferior commainferior Agravesmall ' +
  'Aacutesmall Acircumflexsmall Atildesmall Adieresissmall Aringsmall AEsmall ' +
  'Ccedillasmall Egravesmall Eacutesmall Ecircumflexsmall Edieresissmall Igravesmall ' +
  'Iacutesmall Icircumflexsmall Idieresissmall Ethsmall Ntildesmall Ogravesmall ' +
  'Oacutesmall Ocircumflexsmall Otildesmall Odieresissmall OEsmall Oslashsmall ' +
  'Ugravesmall Uacutesmall Ucircumflexsmall Udieresissmall Yacutesmall Thornsmall ' +
  'Ydieresissmall 001.000 001.001 001.002 001.003 Black Bold Book Light Medium Regular ' +
  'Roman Semibold'
).split(' ');

class Reader {
  constructor(readonly bytes: Uint8Array) {}

  u8(at: number): number {
    const value = this.bytes[at];
    if (value === undefined) {
      throw new RangeError('Font program too short');
    }
    return value;
  }

  u16(at: number): number {
    return (this.u8(at) << 8) | this.u8(at + 1);
  }

  offset(at: number, size: number): number {
    let value = 0;
    for (let index = 0; index < size; index += 1) {
      value = value * 256 + this.u8(at + index);
    }
    return value;
  }
}

interface CffIndex {
  readonly items: readonly Uint8Array[];
  readonly end: number;
}

function readIndex(reader: Reader, at: number): CffIndex {
  const count = reader.u16(at);
  if (count === 0) {
    return { items: [], end: at + 2 };
  }
  if (count > MAX_GLYPHS) {
    throw new RangeError('CFF index too large');
  }
  const size = reader.u8(at + 2);
  const offsets: number[] = [];
  for (let index = 0; index <= count; index += 1) {
    offsets.push(reader.offset(at + 3 + index * size, size));
  }
  const base = at + 2 + (count + 1) * size;
  const items = offsets.slice(0, -1).map((start, index) => {
    const end = offsets[index + 1] ?? start;
    return reader.bytes.subarray(base + start, base + end);
  });
  return { items, end: base + (offsets.at(-1) ?? 1) };
}

/** Reads a real number (nibbles up to an `f` nibble); only its length matters here. */
function skipReal(data: Uint8Array, at: number): number {
  let next = at;
  while (next < data.length) {
    const byte = data[next] ?? 0xff;
    next += 1;
    if ((byte & 0x0f) === 0x0f || byte >> 4 === 0x0f) {
      break;
    }
  }
  return next;
}

/** A CFF DICT: operator (12 xx as 1200 + xx) to its operands. */
function readDict(data: Uint8Array): Map<number, number[]> {
  const dict = new Map<number, number[]>();
  let operands: number[] = [];
  let at = 0;
  while (at < data.length) {
    const b0 = data[at] ?? 0;
    const b1 = data[at + 1] ?? 0;
    if (b0 <= 21) {
      const key = b0 === 12 ? 1200 + b1 : b0;
      at += b0 === 12 ? 2 : 1;
      dict.set(key, operands);
      operands = [];
    } else if (b0 === 28) {
      const value = (b1 << 8) | (data[at + 2] ?? 0);
      operands.push(value > 0x7fff ? value - 0x10000 : value);
      at += 3;
    } else if (b0 === 29) {
      operands.push(
        (b1 << 24) | ((data[at + 2] ?? 0) << 16) | ((data[at + 3] ?? 0) << 8) | (data[at + 4] ?? 0),
      );
      at += 5;
    } else if (b0 === 30) {
      at = skipReal(data, at + 1);
      operands.push(0);
    } else if (b0 >= 32 && b0 <= 246) {
      operands.push(b0 - 139);
      at += 1;
    } else if (b0 >= 247 && b0 <= 250) {
      operands.push((b0 - 247) * 256 + b1 + 108);
      at += 2;
    } else if (b0 >= 251 && b0 <= 254) {
      operands.push(-(b0 - 251) * 256 - b1 - 108);
      at += 2;
    } else {
      at += 1;
    }
  }
  return dict;
}

/** The SID (or CID) of each glyph, glyph 0 (`.notdef`) first. */
function readCharset(reader: Reader, offset: number, glyphs: number): number[] {
  const ids = [0];
  if (offset === 0) {
    // ISOAdobe: SIDs 1 to 228 in order.
    for (let gid = 1; gid < glyphs && gid <= 228; gid += 1) {
      ids.push(gid);
    }
    return ids;
  }
  if (offset < 3) {
    return ids; // Expert charsets: no glyph of a text Zap would write.
  }
  const format = reader.u8(offset);
  if (format > 2) {
    throw new RangeError('Unknown CFF charset format');
  }
  let at = offset + 1;
  while (ids.length < glyphs) {
    if (format === 0) {
      ids.push(reader.u16(at));
      at += 2;
      continue;
    }
    const first = reader.u16(at);
    const left = format === 1 ? reader.u8(at + 2) : reader.u16(at + 2);
    at += format === 1 ? 3 : 4;
    for (let id = first; id <= first + left && ids.length < glyphs; id += 1) {
      ids.push(id);
    }
  }
  return ids;
}

function readCffEncoding(
  reader: Reader,
  offset: number,
  names: readonly (string | undefined)[],
  nameOfSid: (sid: number) => string | undefined,
): Map<number, string> | undefined {
  if (offset < 2) {
    return undefined; // Standard or Expert encoding.
  }
  const map = new Map<number, string>();
  const format = reader.u8(offset);
  let at = offset + 1;
  const assign = (code: number, gid: number): void => {
    const name = names[gid];
    if (name !== undefined && code < 256) {
      map.set(code, name);
    }
  };
  if ((format & 0x7f) === 0) {
    const count = reader.u8(at);
    for (let index = 0; index < count; index += 1) {
      assign(reader.u8(at + 1 + index), index + 1);
    }
    at += 1 + count;
  } else {
    const ranges = reader.u8(at);
    let gid = 1;
    for (let range = 0; range < ranges; range += 1) {
      const first = reader.u8(at + 1 + range * 2);
      const left = reader.u8(at + 2 + range * 2);
      for (let code = first; code <= first + left; code += 1) {
        assign(code, gid);
        gid += 1;
      }
    }
    at += 1 + ranges * 2;
  }
  if ((format & 0x80) !== 0) {
    const supplements = reader.u8(at);
    for (let index = 0; index < supplements; index += 1) {
      const name = nameOfSid(reader.u16(at + 2 + index * 3));
      if (name !== undefined) {
        map.set(reader.u8(at + 1 + index * 3), name);
      }
    }
  }
  return map;
}

const latin1 = new TextDecoder('latin1');

/** Glyphs of a bare CFF program (`FontFile3`, `Type1C` or `CIDFontType0C`). */
export function cffGlyphs(bytes: Uint8Array): ProgramGlyphs | undefined {
  try {
    const reader = new Reader(bytes);
    const names = readIndex(reader, reader.u8(2));
    const topDicts = readIndex(reader, names.end);
    const strings = readIndex(reader, topDicts.end);
    const top = readDict(topDicts.items[0] ?? new Uint8Array());
    const charStrings = top.get(17)?.[0];
    if (charStrings === undefined) {
      return undefined;
    }
    const glyphs = reader.u16(charStrings);
    const ids = readCharset(reader, top.get(15)?.[0] ?? 0, glyphs);
    if (top.has(1230)) {
      // ROS: a CID-keyed font, whose charset holds CIDs.
      return { names: new Set(), cids: new Set(ids.slice(1)), encoding: undefined };
    }
    const nameOfSid = (sid: number): string | undefined => {
      if (sid < STANDARD_STRINGS.length) {
        return STANDARD_STRINGS[sid];
      }
      const item = strings.items[sid - STANDARD_STRINGS.length];
      return item === undefined ? undefined : latin1.decode(item);
    };
    const glyphNames = ids.map(nameOfSid);
    return {
      names: new Set(glyphNames.slice(1).filter((name): name is string => name !== undefined)),
      cids: undefined,
      encoding: readCffEncoding(reader, top.get(16)?.[0] ?? 0, glyphNames, nameOfSid),
    };
  } catch {
    return undefined;
  }
}

/** Decrypts the private part of a Type 1 font (Adobe Type 1 Font Format, § 7.1). */
export function eexecDecrypt(cipher: Uint8Array): Uint8Array {
  let key = 55665;
  const plain = new Uint8Array(cipher.length);
  cipher.forEach((byte, index) => {
    plain[index] = byte ^ (key >> 8);
    key = ((byte + key) * 52845 + 22719) & 0xffff;
  });
  return plain.subarray(4);
}

function isHexDigit(byte: number): boolean {
  return (
    (byte >= 0x30 && byte <= 0x39) ||
    (byte >= 0x41 && byte <= 0x46) ||
    (byte >= 0x61 && byte <= 0x66)
  );
}

function fromHex(bytes: Uint8Array): Uint8Array {
  const digits = [...bytes].filter(isHexDigit);
  const out = new Uint8Array(digits.length >> 1);
  for (let index = 0; index < out.length; index += 1) {
    out[index] = Number.parseInt(
      String.fromCharCode(digits[index * 2] ?? 0x30, digits[index * 2 + 1] ?? 0x30),
      16,
    );
  }
  return out;
}

const NAME = String.raw`[^\s/[\]{}()<>%]+`;

/** The names of `/CharStrings`: `/name length RD <binary> ND`, the binary skipped by length. */
function charStringNames(plain: Uint8Array): Set<string> | undefined {
  const text = latin1.decode(plain);
  const head = text.indexOf('/CharStrings');
  const begin = head < 0 ? -1 : text.indexOf('begin', head);
  if (begin < 0) {
    return undefined;
  }
  const names = new Set<string>();
  const entry = new RegExp(String.raw`\s*/(${NAME})\s+(\d+)\s+\S+ `, 'y');
  let at = begin + 5;
  while (names.size < MAX_GLYPHS) {
    entry.lastIndex = at;
    const match = entry.exec(text);
    if (match?.[1] === undefined) {
      break;
    }
    names.add(match[1]);
    at = entry.lastIndex + Number(match[2]);
    // The closing token (ND, |-, noaccess def…), then the next name or `end`.
    const next = text.indexOf('/', at);
    const end = text.indexOf('end', at);
    if (next < 0 || (end >= 0 && end < next)) {
      break;
    }
    at = next;
  }
  return names;
}

/** Glyphs of a Type 1 program (`FontFile`): `/CharStrings` names and `/Encoding`. */
export function type1Glyphs(
  bytes: Uint8Array,
  clearLength: number | undefined,
): ProgramGlyphs | undefined {
  let start = clearLength ?? 0;
  if (start <= 0 || start > bytes.length) {
    const at = latin1.decode(bytes.subarray(0, Math.min(bytes.length, 1 << 20))).indexOf('eexec');
    if (at < 0) {
      return undefined;
    }
    start = at + 5;
  }
  const clear = latin1.decode(bytes.subarray(0, start));
  while (start < bytes.length && [0x0d, 0x0a, 0x20, 0x09].includes(bytes[start] ?? 0)) {
    start += 1;
  }
  let cipher = bytes.subarray(start);
  if (cipher.length >= 4 && [...cipher.subarray(0, 4)].every(isHexDigit)) {
    cipher = fromHex(cipher);
  }
  const names = charStringNames(eexecDecrypt(cipher));
  if (names === undefined) {
    return undefined;
  }
  const encoding = new Map<number, string>();
  if (!/\/Encoding\s+StandardEncoding\s+def/.test(clear)) {
    for (const match of clear.matchAll(
      new RegExp(String.raw`dup\s+(\d+)\s*/(${NAME})\s+put`, 'g'),
    )) {
      const code = Number(match[1]);
      if (code < 256 && match[2] !== undefined) {
        encoding.set(code, match[2]);
      }
    }
  }
  return { names, cids: undefined, encoding: encoding.size > 0 ? encoding : undefined };
}
