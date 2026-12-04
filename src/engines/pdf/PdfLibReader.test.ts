// @vitest-environment node
import { PdfError } from './PdfError';
import { PdfLibReader } from './PdfLibReader';
import { PdfLimits } from './PdfLimits';
import { makePdf } from './testing';

let nextId = 0;
const reader = new PdfLibReader(PdfLimits.standard(), () => `id-${String((nextId += 1))}`);

async function codeOf(read: Promise<unknown>): Promise<string> {
  const error: unknown = await read.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  if (error instanceof PdfError) {
    return error.code;
  }
  throw new Error('Expected a PdfError');
}

describe('PdfLibReader', () => {
  it('reads a PDF and counts its pages', async () => {
    const bytes = await makePdf(3);

    const source = await reader.read('devis.pdf', bytes);

    expect(source.pageCount).toBe(3);
    expect(source.name).toBe('devis.pdf');
    expect(source.bytes).toBe(bytes);
    expect(source.id).toMatch(/^id-/);
  });

  it('gives every source its own id', async () => {
    const bytes = await makePdf(1);

    const [a, b] = await Promise.all([reader.read('a.pdf', bytes), reader.read('b.pdf', bytes)]);

    expect(a.id).not.toBe(b.id);
  });

  it('refuses a file that is not a PDF, whatever its name', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    expect(await codeOf(reader.read('photo.pdf', png))).toBe('not-a-pdf');
  });

  it('refuses a file over the size limit before reading it', async () => {
    const tiny = new PdfLibReader(
      new PdfLimits({ maxFileBytes: 10, maxTotalBytes: 10, maxFiles: 1, maxTotalPages: 1 }),
    );

    expect(await codeOf(tiny.read('big.pdf', await makePdf(1)))).toBe('file-too-large');
  });

  it('refuses a password-protected PDF', async () => {
    const bytes = await makePdf(1, { password: 'secret' });

    expect(await codeOf(reader.read('locked.pdf', bytes))).toBe('encrypted');
  });

  it('refuses a damaged PDF', async () => {
    const bytes = new TextEncoder().encode('%PDF-1.7\n1 0 obj << /Type /Catalog');

    expect(await codeOf(reader.read('broken.pdf', bytes))).toBe('unreadable');
  });

  it('names the file in the error', async () => {
    const error = await reader
      .read('notes.pdf', new Uint8Array([1, 2, 3]))
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(PdfError);
    expect((error as PdfError).fileName).toBe('notes.pdf');
  });

  it('uses random ids by default', async () => {
    const source = await new PdfLibReader().read('a.pdf', await makePdf(1));

    expect(source.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
