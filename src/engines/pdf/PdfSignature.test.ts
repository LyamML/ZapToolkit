import { PdfSignature } from './PdfSignature';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('PdfSignature', () => {
  it('recognises a PDF header at the start', () => {
    expect(PdfSignature.isPdf(encode('%PDF-1.7\n...'))).toBe(true);
  });

  it('accepts a little junk before the header, as PDF readers do', () => {
    expect(PdfSignature.isPdf(encode(`${' '.repeat(500)}%PDF-1.4`))).toBe(true);
  });

  it('rejects a header found after the first 1024 bytes', () => {
    expect(PdfSignature.isPdf(encode(`${' '.repeat(1020)}%PDF-1.4`))).toBe(false);
  });

  it('rejects an image renamed to .pdf', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    expect(PdfSignature.isPdf(png)).toBe(false);
  });

  it('rejects an empty file', () => {
    expect(PdfSignature.isPdf(new Uint8Array())).toBe(false);
  });
});
