import type { ZipBundle } from '../engines/archive/ZipBundle';
import { PageSequence } from '../engines/pdf/PageSequence';
import { PdfError, type PdfErrorCode } from '../engines/pdf/PdfError';
import type { PdfReader, PdfSource, PdfWriter } from '../engines/pdf/PdfSource';
import type { PdfRequest, PdfResponse } from './pdfProtocol';

export interface HostReply {
  readonly response: PdfResponse;
  /** Buffers to transfer (not copy) back to the page. */
  readonly transfer: Transferable[];
}

/**
 * Runs inside the PDF Web Worker. Keeps the bytes of every opened file, so the page only
 * holds ids and page counts, and heavy parsing never blocks the interface.
 */
export class PdfWorkerHost {
  private readonly sources = new Map<string, PdfSource>();

  constructor(
    private readonly reader: PdfReader,
    private readonly writer: PdfWriter,
    private readonly zip: ZipBundle,
  ) {}

  async handle(request: PdfRequest): Promise<HostReply> {
    try {
      return await this.dispatch(request);
    } catch (error) {
      return { response: this.failure(request, error), transfer: [] };
    }
  }

  private async dispatch(request: PdfRequest): Promise<HostReply> {
    switch (request.type) {
      case 'open': {
        const bytes = new Uint8Array(await request.file.arrayBuffer());
        const source = await this.reader.read(request.name, bytes);
        this.sources.set(source.id, source);
        const opened = { sourceId: source.id, pageCount: source.pageCount };
        return { response: { id: request.id, ok: true, source: opened }, transfer: [] };
      }
      case 'build': {
        const bytes = await this.write(request.pages);
        return { response: { id: request.id, ok: true, bytes }, transfer: [bytes.buffer] };
      }
      case 'split': {
        const files = [];
        for (const part of request.parts) {
          files.push({ name: part.name, bytes: await this.write(part.pages) });
        }
        const bytes = this.zip.pack(files);
        return { response: { id: request.id, ok: true, bytes }, transfer: [bytes.buffer] };
      }
      case 'forget': {
        this.sources.delete(request.sourceId);
        return { response: { id: request.id, ok: true }, transfer: [] };
      }
    }
  }

  private write(pages: Parameters<typeof PageSequence.fromData>[0]): Promise<Uint8Array> {
    return this.writer.write([...this.sources.values()], PageSequence.fromData(pages));
  }

  /** Only a code and a file name cross back: never file content, never a stack trace. */
  private failure(request: PdfRequest, error: unknown): PdfResponse {
    const fallback: PdfErrorCode = request.type === 'open' ? 'unreadable' : 'write-failed';
    const code = error instanceof PdfError ? error.code : fallback;
    const fileName =
      error instanceof PdfError
        ? error.fileName
        : request.type === 'open'
          ? request.name
          : undefined;
    return fileName === undefined
      ? { id: request.id, ok: false, code }
      : { id: request.id, ok: false, code, fileName };
  }
}
