import { EncryptedPDFError, PDFDocument } from '@cantoo/pdf-lib';

import { PdfError } from './PdfError';
import { PdfLimits } from './PdfLimits';
import { PdfSignature } from './PdfSignature';
import type { PdfReader, PdfSource } from './PdfSource';

/**
 * Reads a dropped file with pdf-lib, after cheap checks that need no parsing:
 * size first, then the PDF signature. Defence in depth: each check refuses on its own.
 */
export class PdfLibReader implements PdfReader {
  constructor(
    private readonly limits: PdfLimits = PdfLimits.standard(),
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  async read(name: string, bytes: Uint8Array): Promise<PdfSource> {
    this.limits.assertFileSize(bytes.length, name);
    if (!PdfSignature.isPdf(bytes)) {
      throw new PdfError('not-a-pdf', 'No PDF signature in the first bytes', { fileName: name });
    }
    const { encrypted, pageCount } = await this.inspect(name, bytes);
    if (encrypted) {
      throw new PdfError('encrypted', 'The document is encrypted', { fileName: name });
    }
    if (pageCount === 0) {
      throw new PdfError('unreadable', 'The document has no page', { fileName: name });
    }
    return { id: this.newId(), name, bytes, pageCount };
  }

  private async inspect(
    name: string,
    bytes: Uint8Array,
  ): Promise<{ encrypted: boolean; pageCount: number }> {
    try {
      const document = await PDFDocument.load(bytes, { updateMetadata: false });
      return { encrypted: document.isEncrypted, pageCount: document.getPageCount() };
    } catch (error) {
      const code = error instanceof EncryptedPDFError ? 'encrypted' : 'unreadable';
      throw new PdfError(code, 'pdf-lib could not read the document', {
        fileName: name,
        cause: error,
      });
    }
  }
}
