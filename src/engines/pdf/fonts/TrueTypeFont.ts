/** Raised on a font program that cannot be read. */
export class FontProgramError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FontProgramError';
  }
}

/** A cmap may not map more codes than this, however its groups overlap (Unicode has 0x110000). */
const MAX_CMAP_WORK = 0x110000;

interface TableEntry {
  readonly offset: number;
  readonly length: number;
}

/** Tables kept in a subset: what a PDF reader needs to draw TrueType glyphs (ISO 32000-1, § 9.9). */
const SUBSET_TABLES = [
  'OS/2',
  'cmap',
  'cvt ',
  'fpgm',
  'glyf',
  'head',
  'hhea',
  'hmtx',
  'loca',
  'maxp',
  'name',
  'post',
  'prep',
];

const ARG_1_AND_2_ARE_WORDS = 0x0001;
const WE_HAVE_A_SCALE = 0x0008;
const MORE_COMPONENTS = 0x0020;
const WE_HAVE_AN_X_AND_Y_SCALE = 0x0040;
const WE_HAVE_A_TWO_BY_TWO = 0x0080;

/**
 * Reads the parts of a TrueType or OpenType font program the editor needs: licence bits
 * (`OS/2.fsType`), character map, glyph widths and which glyphs have an outline. Writes a
 * subset that keeps glyph ids (unused glyphs are emptied), so codes can stay glyph ids.
 * Every read is bounds-checked: a malformed font throws `FontProgramError`.
 */
export class TrueTypeFont {
  private readonly view: DataView;
  private readonly tables = new Map<string, TableEntry>();
  private cmapCache: ReadonlyMap<number, number> | undefined;
  private symbolCmapCache: ReadonlyMap<number, number> | undefined;
  private macCmapCache: ReadonlyMap<number, number> | undefined;
  private locaCache: readonly number[] | undefined;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = this.u16(4);
    for (let index = 0; index < count; index += 1) {
      const record = 12 + index * 16;
      const tag = String.fromCharCode(...bytes.subarray(record, record + 4));
      const offset = this.u32(record + 8);
      const length = this.u32(record + 12);
      if (offset + length > bytes.length) {
        throw new FontProgramError(`Table ${tag} out of bounds`);
      }
      this.tables.set(tag, { offset, length });
    }
  }

  hasTable(tag: string): boolean {
    return this.tables.has(tag);
  }

  /** The `fsType` licence bits, or `undefined` without an `OS/2` table. */
  fsType(): number | undefined {
    const table = this.tables.get('OS/2');
    return table === undefined || table.length < 10 ? undefined : this.u16(table.offset + 8);
  }

  unitsPerEm(): number {
    const units = this.u16(this.table('head').offset + 18);
    return units === 0 ? 1000 : units;
  }

  numGlyphs(): number {
    return this.u16(this.table('maxp').offset + 4);
  }

  /** Unicode (platform 3, encoding 1 or 10) to glyph id. */
  unicodeCmap(): ReadonlyMap<number, number> {
    this.cmapCache ??= this.readCmap([
      [3, 10],
      [3, 1],
      [0, 4],
      [0, 3],
    ]);
    return this.cmapCache;
  }

  /** The symbolic cmap (3, 0) of fonts embedded with a built-in encoding. */
  symbolCmap(): ReadonlyMap<number, number> {
    this.symbolCmapCache ??= this.readCmap([[3, 0]]);
    return this.symbolCmapCache;
  }

  /** The Macintosh Roman cmap (1, 0). */
  macCmap(): ReadonlyMap<number, number> {
    this.macCmapCache ??= this.readCmap([[1, 0]]);
    return this.macCmapCache;
  }

  /** Whether the glyph has an outline. Fonts without `glyf` (CFF) are trusted. */
  hasOutline(glyphId: number): boolean {
    if (!this.tables.has('glyf') || !this.tables.has('loca')) {
      return glyphId > 0 && glyphId < this.numGlyphsOrInfinity();
    }
    const loca = this.loca();
    const start = loca[glyphId];
    const end = loca[glyphId + 1];
    return start !== undefined && end !== undefined && end > start;
  }

  /** Advance width of a glyph, in thousandths of the em. */
  advanceWidth(glyphId: number): number {
    const hhea = this.table('hhea');
    const hmtx = this.table('hmtx');
    const metrics = this.u16(hhea.offset + 34);
    if (metrics === 0) {
      return 0;
    }
    const index = Math.min(glyphId, metrics - 1);
    return (this.u16(hmtx.offset + index * 4) * 1000) / this.unitsPerEm();
  }

  /** Ascender and descender from `hhea`, in thousandths of the em. */
  verticalMetrics(): { readonly ascent: number; readonly descent: number } {
    const hhea = this.table('hhea');
    const scale = 1000 / this.unitsPerEm();
    return {
      ascent: this.i16(hhea.offset + 4) * scale,
      descent: this.i16(hhea.offset + 6) * scale,
    };
  }

  /**
   * A copy of the font where only the given glyphs (and the parts of composite glyphs they
   * use) keep an outline; glyph ids do not change. Glyph 0 is always kept.
   */
  subset(glyphIds: Iterable<number>): Uint8Array {
    const loca = this.loca();
    const glyf = this.table('glyf');
    const keep = new Set<number>([0]);
    const pending = [...glyphIds];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      if (keep.has(next) || next >= loca.length - 1) {
        continue;
      }
      keep.add(next);
      pending.push(...this.components(next, loca, glyf));
    }
    const offsets: number[] = [];
    const parts: Uint8Array[] = [];
    let size = 0;
    for (let glyph = 0; glyph < loca.length - 1; glyph += 1) {
      offsets.push(size);
      const start = loca[glyph] ?? 0;
      const end = loca[glyph + 1] ?? start;
      if (keep.has(glyph) && end > start) {
        const data = this.bytes.subarray(glyf.offset + start, glyf.offset + end);
        parts.push(data);
        size += data.length;
        // Glyphs stay 4-byte aligned, so the long loca format is always valid.
        const padding = (4 - (data.length % 4)) % 4;
        if (padding > 0) {
          parts.push(new Uint8Array(padding));
          size += padding;
        }
      }
    }
    offsets.push(size);
    const newGlyf = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      newGlyf.set(part, at);
      at += part.length;
    }
    const newLoca = new Uint8Array(offsets.length * 4);
    const locaView = new DataView(newLoca.buffer);
    offsets.forEach((offset, index) => {
      locaView.setUint32(index * 4, offset);
    });
    const head = this.bytes.slice(
      this.table('head').offset,
      this.table('head').offset + this.table('head').length,
    );
    new DataView(head.buffer).setInt16(50, 1); // indexToLocFormat: long offsets.
    new DataView(head.buffer).setUint32(8, 0); // checkSumAdjustment, set below.
    const replaced = new Map<string, Uint8Array>([
      ['glyf', newGlyf],
      ['loca', newLoca],
      ['head', head],
      ['post', this.shortPost()],
    ]);
    const tables = SUBSET_TABLES.filter((tag) => this.tables.has(tag)).map((tag) => {
      const entry = this.table(tag);
      return {
        tag,
        data: replaced.get(tag) ?? this.bytes.subarray(entry.offset, entry.offset + entry.length),
      };
    });
    return writeFont(tables);
  }

  private numGlyphsOrInfinity(): number {
    return this.tables.has('maxp') ? this.numGlyphs() : Number.POSITIVE_INFINITY;
  }

  /** `post` version 3: no glyph names, which a PDF reader does not need. */
  private shortPost(): Uint8Array {
    const entry = this.table('post');
    const post = this.bytes.slice(entry.offset, entry.offset + Math.min(32, entry.length));
    const out = new Uint8Array(32);
    out.set(post);
    new DataView(out.buffer).setUint32(0, 0x00030000);
    return out;
  }

  private components(glyphId: number, loca: readonly number[], glyf: TableEntry): number[] {
    const start = (loca[glyphId] ?? 0) + glyf.offset;
    const end = (loca[glyphId + 1] ?? 0) + glyf.offset;
    if (end - start < 10 || this.i16(start) >= 0) {
      return [];
    }
    const found: number[] = [];
    let at = start + 10;
    for (let guard = 0; guard < 256 && at + 4 <= end; guard += 1) {
      const flags = this.u16(at);
      found.push(this.u16(at + 2));
      at += 4 + (flags & ARG_1_AND_2_ARE_WORDS ? 4 : 2);
      if (flags & WE_HAVE_A_SCALE) {
        at += 2;
      } else if (flags & WE_HAVE_AN_X_AND_Y_SCALE) {
        at += 4;
      } else if (flags & WE_HAVE_A_TWO_BY_TWO) {
        at += 8;
      }
      if (!(flags & MORE_COMPONENTS)) {
        break;
      }
    }
    return found;
  }

  private loca(): readonly number[] {
    if (this.locaCache === undefined) {
      const entry = this.table('loca');
      const long = this.i16(this.table('head').offset + 50) === 1;
      const count = this.numGlyphs() + 1;
      const offsets: number[] = [];
      for (let index = 0; index < count; index += 1) {
        const at = entry.offset + index * (long ? 4 : 2);
        if (at + (long ? 4 : 2) > entry.offset + entry.length) {
          break;
        }
        offsets.push(long ? this.u32(at) : this.u16(at) * 2);
      }
      this.locaCache = offsets;
    }
    return this.locaCache;
  }

  private readCmap(wanted: readonly (readonly [number, number])[]): ReadonlyMap<number, number> {
    const table = this.tables.get('cmap');
    if (table === undefined) {
      return new Map();
    }
    const count = this.u16(table.offset + 2);
    const records = new Map<string, number>();
    for (let index = 0; index < count; index += 1) {
      const record = table.offset + 4 + index * 8;
      records.set(
        `${String(this.u16(record))}/${String(this.u16(record + 2))}`,
        this.u32(record + 4),
      );
    }
    for (const [platform, encoding] of wanted) {
      const offset = records.get(`${String(platform)}/${String(encoding)}`);
      if (offset !== undefined) {
        return this.readSubtable(table.offset + offset);
      }
    }
    return new Map();
  }

  private readSubtable(at: number): ReadonlyMap<number, number> {
    const map = new Map<number, number>();
    const format = this.u16(at);
    if (format === 0) {
      for (let code = 0; code < 256; code += 1) {
        const glyph = this.u8(at + 6 + code);
        if (glyph !== 0) {
          map.set(code, glyph);
        }
      }
    } else if (format === 4) {
      this.readFormat4(at, map);
    } else if (format === 6) {
      const first = this.u16(at + 6);
      const count = this.u16(at + 8);
      for (let index = 0; index < count; index += 1) {
        const glyph = this.u16(at + 10 + index * 2);
        if (glyph !== 0) {
          map.set(first + index, glyph);
        }
      }
    } else if (format === 12) {
      const groups = this.u32(at + 12);
      let work = 0;
      for (let index = 0; index < groups && work < MAX_CMAP_WORK; index += 1) {
        const group = at + 16 + index * 12;
        const start = this.u32(group);
        const end = Math.min(this.u32(group + 4), start + 0xffff);
        const glyph = this.u32(group + 8);
        for (let code = start; code <= end && work < MAX_CMAP_WORK; code += 1) {
          map.set(code, glyph + code - start);
          work += 1;
        }
      }
    }
    return map;
  }

  private readFormat4(at: number, map: Map<number, number>): void {
    const segments = this.u16(at + 6) / 2;
    const ends = at + 14;
    const starts = ends + segments * 2 + 2;
    const deltas = starts + segments * 2;
    const rangeOffsets = deltas + segments * 2;
    let work = 0;
    for (let segment = 0; segment < segments && work < MAX_CMAP_WORK; segment += 1) {
      const end = this.u16(ends + segment * 2);
      const start = this.u16(starts + segment * 2);
      const delta = this.i16(deltas + segment * 2);
      const rangeAt = rangeOffsets + segment * 2;
      const rangeOffset = this.u16(rangeAt);
      for (let code = start; code <= end && code !== 0xffff; code += 1) {
        work += 1;
        let glyph: number;
        if (rangeOffset === 0) {
          glyph = (code + delta) & 0xffff;
        } else {
          const glyphAt = rangeAt + rangeOffset + (code - start) * 2;
          const raw = glyphAt + 2 <= this.bytes.length ? this.u16(glyphAt) : 0;
          glyph = raw === 0 ? 0 : (raw + delta) & 0xffff;
        }
        if (glyph !== 0) {
          map.set(code, glyph);
        }
      }
    }
  }

  private table(tag: string): TableEntry {
    const entry = this.tables.get(tag);
    if (entry === undefined) {
      throw new FontProgramError(`No ${tag} table`);
    }
    return entry;
  }

  private check(offset: number, size: number): void {
    if (offset < 0 || offset + size > this.bytes.length) {
      throw new FontProgramError('Read out of bounds');
    }
  }

  private u8(offset: number): number {
    this.check(offset, 1);
    return this.view.getUint8(offset);
  }

  private u16(offset: number): number {
    this.check(offset, 2);
    return this.view.getUint16(offset);
  }

  private i16(offset: number): number {
    this.check(offset, 2);
    return this.view.getInt16(offset);
  }

  private u32(offset: number): number {
    this.check(offset, 4);
    return this.view.getUint32(offset);
  }
}

function checksum(data: Uint8Array): number {
  const padded = new Uint8Array(Math.ceil(data.length / 4) * 4);
  padded.set(data);
  const view = new DataView(padded.buffer);
  let sum = 0;
  for (let at = 0; at < padded.length; at += 4) {
    sum = (sum + view.getUint32(at)) >>> 0;
  }
  return sum;
}

/** Assembles a font file from its tables, with checksums and the head adjustment. */
export function writeFont(
  tables: readonly { readonly tag: string; readonly data: Uint8Array }[],
): Uint8Array {
  const sorted = [...tables].sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const headerSize = 12 + sorted.length * 16;
  let size = headerSize;
  for (const table of sorted) {
    size += Math.ceil(table.data.length / 4) * 4;
  }
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  const count = sorted.length;
  let power = 1;
  let log = 0;
  while (power * 2 <= count) {
    power *= 2;
    log += 1;
  }
  view.setUint32(0, 0x00010000);
  view.setUint16(4, count);
  view.setUint16(6, power * 16);
  view.setUint16(8, log);
  view.setUint16(10, count * 16 - power * 16);
  let offset = headerSize;
  let headOffset = -1;
  sorted.forEach((table, index) => {
    const record = 12 + index * 16;
    for (let char = 0; char < 4; char += 1) {
      view.setUint8(record + char, table.tag.charCodeAt(char));
    }
    view.setUint32(record + 4, checksum(table.data));
    view.setUint32(record + 8, offset);
    view.setUint32(record + 12, table.data.length);
    out.set(table.data, offset);
    if (table.tag === 'head') {
      headOffset = offset;
    }
    offset += Math.ceil(table.data.length / 4) * 4;
  });
  if (headOffset >= 0) {
    view.setUint32(headOffset + 8, (0xb1b0afba - checksum(out)) >>> 0);
  }
  return out;
}
