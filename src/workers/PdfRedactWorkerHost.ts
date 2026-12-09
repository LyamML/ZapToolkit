import type { JpegCodec } from '../engines/pdf/edit/ImageAreaEraser';
import type { PageTextReader } from '../engines/pdf/edit/TextCheck';
import { PdfError } from '../engines/pdf/PdfError';
import { PdfContentLimitError } from '../engines/pdf/pdfObjects';
import type { PageRasterizer } from '../engines/pdf/redact/PageRaster';
import { PdfRedactDocument } from '../engines/pdf/redact/PdfRedactDocument';
import { RedactError } from '../engines/pdf/redact/RedactError';
import { RedactionWriter, type RedactionProgress } from '../engines/pdf/redact/RedactionWriter';
import type {
  OpenedDocument,
  PdfRedactFailure,
  PdfRedactRequest,
  PdfRedactResponse,
  PdfRedactResults,
  PdfRedactRequestType,
} from './pdfRedactProtocol';

class NoDocument extends Error {}

/** A rasterizer that must be released once the pass is over (pdf.js holds the file). */
export interface ClosablePageRasterizer extends PageRasterizer {
  close?(): Promise<void>;
}

/** What the host needs from the browser: pdf.js to draw pages, the codec and the reader. */
export interface RedactEnvironment {
  readonly openRasterizer: (bytes: Uint8Array) => Promise<ClosablePageRasterizer>;
  readonly jpeg?: JpegCodec;
  readonly reader?: PageTextReader;
}

/**
 * Runs inside the redaction Web Worker: opens the document once, searches it, and writes the
 * redacted file with the engine. A crafted PDF that hangs the parser is stopped with the
 * worker; only results and failure codes cross back (STRIDE "Tampering").
 */
export class PdfRedactWorkerHost {
  private document: PdfRedactDocument | undefined;

  constructor(private readonly environment: RedactEnvironment) {}

  async handle(
    request: PdfRedactRequest,
    progress: (progress: RedactionProgress) => void = () => undefined,
  ): Promise<PdfRedactResponse> {
    try {
      return { id: request.id, ok: true, result: await this.answer(request, progress) };
    } catch (error) {
      return { id: request.id, ok: false, failure: failureOf(error) };
    }
  }

  private async answer(
    request: PdfRedactRequest,
    progress: (progress: RedactionProgress) => void,
  ): Promise<PdfRedactResults[PdfRedactRequestType]> {
    if (request.type === 'open') {
      this.document = undefined;
      const document = await PdfRedactDocument.open(new Uint8Array(request.bytes), request.name);
      this.document = document;
      const opened: OpenedDocument = { ...document.summary(), hasText: document.hasText() };
      return opened;
    }
    const document = this.document;
    if (document === undefined) {
      throw new NoDocument();
    }
    if (request.type === 'search') {
      return document.search(request.query, { matchCase: request.matchCase });
    }
    const rasterizer = await this.environment.openRasterizer(document.bytes);
    try {
      const writer = new RedactionWriter({
        rasterizer,
        progress,
        ...(this.environment.jpeg === undefined ? {} : { jpeg: this.environment.jpeg }),
        ...(this.environment.reader === undefined ? {} : { reader: this.environment.reader }),
      });
      const outcome = await writer.write(document.bytes, request.plan);
      return {
        bytes: outcome.bytes.slice().buffer,
        pages: outcome.pages,
        scrubbed: outcome.scrubbed,
        kept: outcome.kept,
      };
    } finally {
      await rasterizer.close?.().catch(() => undefined);
    }
  }
}

function failureOf(error: unknown): PdfRedactFailure {
  if (error instanceof PdfError) {
    return { code: error.code, fileName: error.fileName };
  }
  if (error instanceof RedactError) {
    return { code: error.code, problems: error.problems };
  }
  if (error instanceof PdfContentLimitError) {
    return { code: 'too-complex', problems: [] };
  }
  if (error instanceof NoDocument) {
    return { code: 'no-document' };
  }
  return { code: 'worker-failed' };
}
