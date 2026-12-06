import { cffGlyphs, eexecDecrypt, type1Glyphs } from './FontPrograms';
import { cffProgram } from './testing';

describe('cffGlyphs', () => {
  it('reads glyph names of a format 0 charset, standard and custom strings', () => {
    // .notdef, A (SID 34), eacute (SID 207), zapglyph (SID 391, the first custom string).
    const program = cffProgram({
      charset: [0, 0, 34, 0, 207, 0x01, 0x87],
      glyphs: 4,
      strings: ['zapglyph'],
    });
    expect(cffGlyphs(program)).toEqual({
      names: new Set(['A', 'eacute', 'zapglyph']),
      cids: undefined,
      encoding: undefined,
    });
  });

  it('reads ranges of format 1 and 2 charsets, and the ISOAdobe charset', () => {
    const one = cffGlyphs(cffProgram({ charset: [1, 0, 34, 2], glyphs: 4 }));
    expect([...(one?.names ?? [])]).toEqual(['A', 'B', 'C']);
    const two = cffGlyphs(cffProgram({ charset: [2, 0, 66, 0, 1], glyphs: 3 }));
    expect([...(two?.names ?? [])]).toEqual(['a', 'b']);
    const iso = cffGlyphs(cffProgram({ charset: 0, glyphs: 3 }));
    expect([...(iso?.names ?? [])]).toEqual(['space', 'exclam']);
  });

  it('reads a custom encoding, by codes and by ranges, with supplements', () => {
    const byCodes = cffGlyphs(
      cffProgram({ charset: [0, 0, 34, 0, 35], glyphs: 3, encoding: [0, 2, 0x61, 0x62] }),
    );
    expect(byCodes?.encoding).toEqual(
      new Map([
        [0x61, 'A'],
        [0x62, 'B'],
      ]),
    );
    const byRanges = cffGlyphs(
      cffProgram({
        charset: [0, 0, 34, 0, 35],
        glyphs: 3,
        encoding: [0x81, 1, 0x41, 1, 1, 0x7a, 0, 66],
      }),
    );
    expect(byRanges?.encoding).toEqual(
      new Map([
        [0x41, 'A'],
        [0x42, 'B'],
        [0x7a, 'a'],
      ]),
    );
  });

  it('reads the CIDs of a CID-keyed program', () => {
    const program = cffProgram({ charset: [0, 0, 5, 0x02, 0xbc], glyphs: 3, cid: true });
    expect(cffGlyphs(program)?.cids).toEqual(new Set([5, 700]));
  });

  it('gives nothing for a damaged or unknown program', () => {
    expect(cffGlyphs(Uint8Array.of(1, 0, 4))).toBeUndefined();
    expect(cffGlyphs(cffProgram({ charset: [7], glyphs: 2 }))).toBeUndefined();
    const noGlyphs = cffProgram({ charset: 0, glyphs: 1 });
    expect(cffGlyphs(noGlyphs.subarray(0, noGlyphs.length - 8))).toBeUndefined();
  });
});

describe('type1Glyphs', () => {
  /** A Type 1 program: clear part, then the private part encrypted with the eexec key. */
  function type1(clear: string, privatePart: string, hex: boolean): Uint8Array {
    let key = 55665;
    const cipher = new TextEncoder().encode(privatePart).map((byte) => {
      const out = byte ^ (key >> 8);
      key = ((out + key) * 52845 + 22719) & 0xffff;
      return out;
    });
    const head = new TextEncoder().encode(clear);
    const tail = hex
      ? new TextEncoder().encode(
          [...cipher].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
        )
      : cipher;
    const file = new Uint8Array(head.length + tail.length);
    file.set(head);
    file.set(tail, head.length);
    return file;
  }

  const PRIVATE = 'xxxx/CharStrings 2 dict dup begin\n/A 3 RD a)c ND\n/eacute 2 RD /e ND\nend\n';

  it('reads a binary private part, and finds eexec when Length1 is wrong', () => {
    const clear = '%!FontType1\n/Encoding StandardEncoding def\ncurrentfile eexec\n';
    const file = type1(clear, PRIVATE, false);
    for (const length1 of [clear.length, 0, undefined, file.length + 10]) {
      const glyphs = type1Glyphs(file, length1);
      expect(glyphs?.names).toEqual(new Set(['A', 'eacute']));
      expect(glyphs?.encoding).toBeUndefined();
    }
  });

  it('reads a hexadecimal private part and a custom encoding', () => {
    const clear =
      '%!FontType1\n/Encoding 256 array\ndup 65 /alpha put\ndup 66 /beta put\nreadonly def\ncurrentfile eexec\n';
    const plain = new TextEncoder().encode(
      'xxxx/CharStrings 2 dict dup begin\n/alpha 3 RD abc ND\n/beta 2 RD de ND\nend\n',
    );
    // Encrypt with the eexec key, so the reader's decryption gives the plain text back.
    let key = 55665;
    const cipher = plain.map((byte) => {
      const out = byte ^ (key >> 8);
      key = ((out + key) * 52845 + 22719) & 0xffff;
      return out;
    });
    expect(new TextDecoder().decode(eexecDecrypt(cipher))).toContain('/CharStrings');
    const hex = [...cipher].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const file = new TextEncoder().encode(clear + hex);
    const glyphs = type1Glyphs(file, clear.length);
    expect(glyphs?.names).toEqual(new Set(['alpha', 'beta']));
    expect(glyphs?.encoding).toEqual(
      new Map([
        [65, 'alpha'],
        [66, 'beta'],
      ]),
    );
  });

  it('gives nothing without eexec or CharStrings', () => {
    expect(type1Glyphs(new TextEncoder().encode('not a font'), undefined)).toBeUndefined();
    expect(type1Glyphs(new TextEncoder().encode('x eexec\n00000000'), undefined)).toBeUndefined();
  });
});
