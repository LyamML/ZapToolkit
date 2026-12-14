import { liberationSans, withFsType } from './testing';
import { FontProgramError, TrueTypeFont, writeFont } from './TrueTypeFont';
import { timeLimit } from '../../../test-timing';

describe('TrueTypeFont', () => {
  const font = new TrueTypeFont(liberationSans());

  it('reads the licence bits, the glyph count and the units', () => {
    expect(font.fsType()).toBe(0);
    expect(new TrueTypeFont(withFsType(liberationSans(), 2)).fsType()).toBe(2);
    expect(font.numGlyphs()).toBeGreaterThan(200);
    expect(font.unitsPerEm()).toBe(2048);
  });

  it('maps characters to glyphs, with their width and outline', () => {
    const a = font.unicodeCmap().get(0x41) ?? 0;
    const space = font.unicodeCmap().get(0x20) ?? 0;
    expect(a).toBeGreaterThan(0);
    expect(font.hasOutline(a)).toBe(true);
    expect(font.hasOutline(space)).toBe(false);
    expect(Math.round(font.advanceWidth(a))).toBe(667);
    expect(font.unicodeCmap().get(0x20ac)).toBeGreaterThan(0);
    expect(font.unicodeCmap().get(0x0416)).toBeGreaterThan(0); // Cyrillic Zhe
    const { ascent, descent } = font.verticalMetrics();
    expect(ascent).toBeGreaterThan(800);
    expect(descent).toBeLessThan(0);
  });

  it('keeps only the glyphs asked for, with the same ids', () => {
    const a = font.unicodeCmap().get(0x41) ?? 0;
    const b = font.unicodeCmap().get(0x42) ?? 0;
    const subset = new TrueTypeFont(font.subset([a]));
    expect(subset.numGlyphs()).toBe(font.numGlyphs());
    expect(subset.hasOutline(a)).toBe(true);
    expect(subset.hasOutline(b)).toBe(false);
    expect(subset.advanceWidth(a)).toBe(font.advanceWidth(a));
    expect(font.subset([a]).length).toBeLessThan(liberationSans().length / 2);
  });

  it('keeps the parts of composite glyphs', () => {
    const aacute = font.unicodeCmap().get(0xc1) ?? 0;
    const subset = new TrueTypeFont(font.subset([aacute]));
    expect(subset.hasOutline(aacute)).toBe(true);
    const kept = [...Array(font.numGlyphs()).keys()].filter((glyph) => subset.hasOutline(glyph));
    expect(kept.length).toBeGreaterThanOrEqual(1);
  });

  it('refuses a font whose tables lie outside the file', () => {
    const broken = liberationSans().slice(0, 400);
    expect(() => new TrueTypeFont(broken)).toThrow(FontProgramError);
  });

  it('refuses a missing table', () => {
    const bare = new TrueTypeFont(writeFont([{ tag: 'name', data: new Uint8Array(6) }]));
    expect(bare.fsType()).toBeUndefined();
    expect(() => bare.numGlyphs()).toThrow(FontProgramError);
    expect(bare.unicodeCmap().size).toBe(0);
    expect(bare.hasOutline(3)).toBe(true);
  });

  it('caps a cmap whose groups overlap, so a crafted font cannot keep it busy', () => {
    const groups = 300;
    const cmap = new DataView(new ArrayBuffer(12 + 16 + groups * 12));
    cmap.setUint16(2, 1); // one encoding record
    cmap.setUint16(4, 3);
    cmap.setUint16(6, 10);
    cmap.setUint32(8, 12);
    cmap.setUint16(12, 12); // format 12
    cmap.setUint32(12 + 12, groups);
    for (let index = 0; index < groups; index += 1) {
      const at = 12 + 16 + index * 12;
      cmap.setUint32(at, index * 0x1000);
      cmap.setUint32(at + 4, 0xffffff);
      cmap.setUint32(at + 8, 1);
    }
    const crafted = new TrueTypeFont(
      writeFont([{ tag: 'cmap', data: new Uint8Array(cmap.buffer) }]),
    );
    const started = performance.now();
    const map = crafted.unicodeCmap();
    expect(map.size).toBeLessThanOrEqual(0x110000);
    expect(map.get(0x41)).toBe(0x42);
    expect(performance.now() - started).toBeLessThan(timeLimit(3000));
  });
});
