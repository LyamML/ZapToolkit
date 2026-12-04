import { PDFDocument } from '@cantoo/pdf-lib';

/**
 * Test helper: builds a PDF whose pages have distinct widths (100, 101, 102…),
 * so a test can tell which source page ended up where.
 */
export async function makePdf(
  pageCount: number,
  options: { firstWidth?: number; title?: string; author?: string; password?: string } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const document = await PDFDocument.create();
  const firstWidth = options.firstWidth ?? 100;
  for (let index = 0; index < pageCount; index += 1) {
    document.addPage([firstWidth + index, 200]);
  }
  if (options.title !== undefined) {
    document.setTitle(options.title);
  }
  if (options.author !== undefined) {
    document.setAuthor(options.author);
  }
  if (options.password !== undefined) {
    document.encrypt({ userPassword: options.password, ownerPassword: options.password });
  }
  return document.save();
}
