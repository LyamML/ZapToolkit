import type { JpegCodec } from '../engines/pdf/edit/ImageAreaEraser';
import { PdfEditError } from '../engines/pdf/edit/PdfEditError';
import { PdfEditorDocument } from '../engines/pdf/edit/PdfEditorDocument';
import { PdfEditWriter } from '../engines/pdf/edit/PdfEditWriter';
import type { ZapFontSource } from '../engines/pdf/edit/TextPainter';
import { TrueTypeFont } from '../engines/pdf/fonts/TrueTypeFont';
import { PdfError } from '../engines/pdf/PdfError';
import type {
  PdfEditFailure,
  PdfEditRequest,
  PdfEditRequestType,
  PdfEditResponse,
  PdfEditResults,
} from './pdfEditProtocol';

class NoDocument extends Error {}

const WHITE = /^\s$/u;

/**
 * Runs inside the PDF editor's Web Worker: opens the document once, answers the page's
 * questions (words, fonts, search) and writes the edited file. A crafted PDF that hangs the
 * parser is stopped with the worker; only results and failure codes cross back.
 */
export class PdfEditWorkerHost {
  private document: PdfEditorDocument | undefined;
  private liberation: Promise<TrueTypeFont> | undefined;

  constructor(
    private readonly fonts: ZapFontSource,
    private readonly jpeg?: JpegCodec,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async handle(request: PdfEditRequest): Promise<PdfEditResponse> {
    try {
      return { id: request.id, ok: true, result: await this.answer(request) };
    } catch (error) {
      return { id: request.id, ok: false, failure: failureOf(error) };
    }
  }

  private async answer(request: PdfEditRequest): Promise<PdfEditResults[PdfEditRequestType]> {
    if (request.type === 'open') {
      this.document = undefined;
      this.document = await PdfEditorDocument.open(new Uint8Array(request.bytes), request.name);
      return this.document.summary();
    }
    const document = this.document;
    if (document === undefined) {
      throw new NoDocument();
    }
    switch (request.type) {
      case 'words':
        return document.text(request.page);
      case 'search':
        return document.search(request.query);
      case 'check': {
        const first = document.check(request.font, request.text, () => []);
        if (first.kind !== 'zap' || first.family !== 'sans') {
          return first;
        }
        // Liberation Sans is loaded only when a text may need it.
        const font = await this.liberationSans();
        return document.check(request.font, request.text, (text) =>
          [...new Set(Array.from(text))].filter(
            (char) => !WHITE.test(char) && !font.unicodeCmap().has(char.codePointAt(0) ?? 0),
          ),
        );
      }
      case 'save': {
        const writer = new PdfEditWriter(this.fonts, this.jpeg, this.now);
        const bytes = await writer.write(document.bytes, request.plan);
        return { bytes: bytes.slice().buffer };
      }
    }
  }

  private async liberationSans(): Promise<TrueTypeFont> {
    this.liberation ??= this.fonts.load(false, false).then((bytes) => new TrueTypeFont(bytes));
    try {
      return await this.liberation;
    } catch (error) {
      this.liberation = undefined;
      throw new PdfEditError('font-unavailable', 'Liberation Sans could not be loaded', {
        cause: error,
      });
    }
  }
}

function failureOf(error: unknown): PdfEditFailure {
  if (error instanceof PdfError) {
    return { code: error.code, fileName: error.fileName };
  }
  if (error instanceof PdfEditError) {
    return { code: error.code, character: error.character };
  }
  if (error instanceof NoDocument) {
    return { code: 'no-document' };
  }
  return { code: 'worker-failed' };
}
