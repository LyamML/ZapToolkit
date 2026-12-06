import { zlibSync } from 'fflate';

import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';

import { boundedInflate, decodedBytes, PdfContentLimitError } from '../pdfObjects';
import { balancedWrap } from './ContentBalance';
import { ContentBudget } from './ContentBudget';
import { ContentInterpreter, type ContentResources } from './ContentInterpreter';
import { ContentTokenizer } from './ContentTokenizer';
import { childPath, parentPath, segmentsOf } from './StreamPath';

function parse(source: string): ReturnType<typeof ContentTokenizer.parse> {
  return ContentTokenizer.parse(new TextEncoder().encode(source));
}

const noResources: ContentResources = { font: () => undefined, xObject: () => undefined };

describe('balancedWrap', () => {
  it('wraps a balanced content in one q … Q', () => {
    expect(balancedWrap(parse('q 1 0 0 1 5 5 cm Q'))).toEqual({ prefix: 'q\n', suffix: '\nQ\n' });
  });

  it('opens a q for every unmatched Q, and closes what the content leaves saved', () => {
    const wrap = balancedWrap(parse('Q Q q q 2 w'));
    expect(wrap.prefix).toBe('q\nq\nq\n');
    expect(wrap.suffix).toBe('\nQ\nQ\nQ\n');
  });

  it('ends a text block the content leaves open', () => {
    expect(balancedWrap(parse('BT /F1 12 Tf (a) Tj')).suffix).toBe('\nET\nQ\n');
  });
});

describe('StreamPath', () => {
  it('gives each call of an XObject its own path, names encoded', () => {
    const path = childPath(childPath('', 'Fx', 3), 'a/b@c', 7);
    expect(path).toBe('Fx@3/a%2Fb%40c@7');
    expect(segmentsOf(path)).toEqual([
      { name: 'Fx', op: 3 },
      { name: 'a/b@c', op: 7 },
    ]);
    expect(parentPath(path)).toBe('Fx@3');
    expect(parentPath('Fx@3')).toBe('');
    expect(segmentsOf('')).toEqual([]);
    expect(segmentsOf('Old')).toEqual([{ name: 'Old', op: -1 }]);
  });
});

describe('ContentBudget', () => {
  it('stops a page that runs too many operations or draws too many glyphs', () => {
    const tight = (): ContentBudget => new ContentBudget({ bytes: 100, operations: 3, glyphs: 2 });
    expect(() => ContentInterpreter.scan(parse('q Q q Q'), noResources, tight())).toThrow(
      PdfContentLimitError,
    );
    const budget = tight();
    budget.spendGlyph();
    budget.spendGlyph();
    expect(() => {
      budget.spendGlyph();
    }).toThrow(PdfContentLimitError);
    const bytes = tight();
    bytes.spendBytes(60);
    expect(bytes.bytesLeft).toBe(40);
    expect(() => {
      bytes.spendBytes(41);
    }).toThrow(PdfContentLimitError);
  });
});

describe('boundedInflate', () => {
  const text = new TextEncoder().encode('BT (Bonjour) Tj ET '.repeat(1000));

  it('inflates zlib and raw deflate data', () => {
    const decoder = new TextDecoder();
    const expected = decoder.decode(text);
    expect(decoder.decode(boundedInflate(Uint8Array.from(zlibSync(text))))).toBe(expected);
    const raw = Uint8Array.from(zlibSync(text)).subarray(2);
    expect(decoder.decode(boundedInflate(raw))).toBe(expected);
  });

  it('refuses data that inflates past the limit', () => {
    const packed = Uint8Array.from(zlibSync(new Uint8Array(1_000_000)));
    expect(() => boundedInflate(packed, 999_999)).toThrow(PdfContentLimitError);
    expect(boundedInflate(packed, 1_000_000)).toHaveLength(1_000_000);
  });

  it('keeps what was read before a damaged tail, and fails on garbage', () => {
    // Random bytes do not pack: the data spans several slices of the inflater.
    const noise = new Uint8Array(200_000);
    for (let at = 0; at < noise.length; at += 65_536) {
      crypto.getRandomValues(noise.subarray(at, at + 65_536));
    }
    const packed = Uint8Array.from(zlibSync(noise));
    const cut = boundedInflate(packed.subarray(0, packed.length - 1000));
    expect(cut.length).toBeGreaterThan(0);
    expect(cut.length).toBeLessThan(noise.length);
    expect(() => boundedInflate(Uint8Array.of(0xff, 0xff, 0xff, 0xff))).toThrow();
  });

  it('decodes a stream with a ceiling, after a first Flate stage', async () => {
    const document = await PDFDocument.create();
    const packed = Uint8Array.from(zlibSync(new Uint8Array(2048).fill(0x41)));
    const stream = PDFRawStream.of(
      document.context.obj({ Filter: 'FlateDecode', Length: packed.length }),
      packed,
    );
    expect(decodedBytes(stream)).toHaveLength(2048);
    expect(() => decodedBytes(stream, 1024)).toThrow(PdfContentLimitError);
    const hex = PDFRawStream.of(
      document.context.obj({ Filter: 'ASCIIHexDecode' }),
      new TextEncoder().encode('414243>'),
    );
    expect(new TextDecoder().decode(decodedBytes(hex))).toBe('ABC');
    expect(() => decodedBytes(hex, 2)).toThrow(PdfContentLimitError);
    expect(stream.dict.get(PDFName.of('Filter'))).toBeDefined();
  });
});
