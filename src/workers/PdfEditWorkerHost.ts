import type { JpegCodec } from '../engines/pdf/edit/ImageAreaEraser';
import { PdfEditError } from '../engines/pdf/edit/PdfEditError';
import { PdfEditorDocument } from '../engines/pdf/edit/PdfEditorDocument';
import { PdfEditWriter } from '../engines/pdf/edit/PdfEditWriter';
import type { PageTextReader } from '../engines/pdf/edit/TextCheck';
import type { ZapFontSource } from '../engines/pdf/edit/TextPainter';
import type { ZapFamily } from '../engines/pdf/fonts/FontChooser';
import { TrueTypeFont } from '../engines/pdf/fonts/TrueTypeFont';
import { PdfError } from '../engines/pdf/PdfError';
import { PdfContentLimitError } from '../engines/pdf/pdfObjects';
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
  private readonly liberation = new Map<ZapFamily, Promise<TrueTypeFont>>();

  constructor(
    private readonly fonts: ZapFontSource,
    private readonly jpeg?: JpegCodec,
    private readonly now: () => Date = () => new Date(),
    private readonly reader?: PageTextReader,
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
        if (first.kind !== 'zap') {
          return first;
        }
        // A Liberation family is loaded only when a text falls to it.
        const families = new Map<ZapFamily, TrueTypeFont>();
        for (const family of new Set<ZapFamily>([first.family, 'sans'])) {
          families.set(family, await this.liberationFont(family));
        }
        return document.check(request.font, request.text, (family, text) => {
          const font = families.get(family);
          return [...new Set(Array.from(text))].filter(
            (char) =>
              !WHITE.test(char) && font?.unicodeCmap().has(char.codePointAt(0) ?? 0) !== true,
          );
        });
      }
      case 'save': {
        const writer = new PdfEditWriter(this.fonts, this.jpeg, this.now, this.reader);
        const outcome = await writer.writeWithReport(document.bytes, request.plan);
        return { bytes: outcome.bytes.slice().buffer, remnants: outcome.remnants };
      }
    }
  }

  private async liberationFont(family: ZapFamily): Promise<TrueTypeFont> {
    let font = this.liberation.get(family);
    if (font === undefined) {
      font = this.fonts.load(family, false, false).then((bytes) => new TrueTypeFont(bytes));
      this.liberation.set(family, font);
    }
    try {
      return await font;
    } catch (error) {
      this.liberation.delete(family);
      throw new PdfEditError('font-unavailable', 'A Liberation font could not be loaded', {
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
  if (error instanceof PdfContentLimitError) {
    return { code: 'too-complex', character: undefined };
  }
  if (error instanceof NoDocument) {
    return { code: 'no-document' };
  }
  return { code: 'worker-failed' };
}
