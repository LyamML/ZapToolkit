import type { PageSequence } from './PageSequence';

/** A PDF file accepted by the organiser. */
export interface PdfSource {
  readonly id: string;
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly pageCount: number;
}

/** Reads and checks a file the user dropped. */
export interface PdfReader {
  read(name: string, bytes: Uint8Array): Promise<PdfSource>;
}

/** Builds a new PDF from pages of the given sources. */
export interface PdfWriter {
  write(sources: readonly PdfSource[], sequence: PageSequence): Promise<Uint8Array>;
}
