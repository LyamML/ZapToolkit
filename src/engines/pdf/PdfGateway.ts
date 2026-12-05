import type { PageSequence } from './PageSequence';

/** A source accepted by the engine: the page keeps only its id and page count. */
export interface OpenedSource {
  readonly sourceId: string;
  readonly pageCount: number;
}

export interface NamedSequence {
  readonly name: string;
  readonly sequence: PageSequence;
}

/**
 * What a PDF tool needs from the PDF engine, wherever it runs.
 *
 * Declared here, on the side that uses it, so the tools depend on the engine and the
 * Web Worker implements this contract (dependency inversion), never the other way round.
 */
export interface PdfGateway {
  open(file: Blob, name: string): Promise<OpenedSource>;
  build(sequence: PageSequence): Promise<Uint8Array>;
  /** Builds one PDF per part and packs them in a ZIP. */
  split(parts: readonly NamedSequence[]): Promise<Uint8Array>;
  forget(sourceId: string): void;
}
