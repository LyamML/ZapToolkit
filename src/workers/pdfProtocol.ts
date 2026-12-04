import type { PageRefData } from '../engines/pdf/PageRef';
import type { PdfErrorCode } from '../engines/pdf/PdfError';
import type { PageSequence } from '../engines/pdf/PageSequence';

/** A source accepted by the worker: the page keeps only its id and page count. */
export interface OpenedSource {
  readonly sourceId: string;
  readonly pageCount: number;
}

export interface NamedSequence {
  readonly name: string;
  readonly sequence: PageSequence;
}

/** What the tool page needs from the PDF engine, wherever it runs. */
export interface PdfGateway {
  open(file: Blob, name: string): Promise<OpenedSource>;
  build(sequence: PageSequence): Promise<Uint8Array>;
  /** Builds one PDF per part and packs them in a ZIP. */
  split(parts: readonly NamedSequence[]): Promise<Uint8Array>;
  forget(sourceId: string): void;
}

export type PdfRequestBody =
  | { readonly type: 'open'; readonly file: Blob; readonly name: string }
  | { readonly type: 'build'; readonly pages: readonly PageRefData[] }
  | {
      readonly type: 'split';
      readonly parts: readonly { readonly name: string; readonly pages: readonly PageRefData[] }[];
    }
  | { readonly type: 'forget'; readonly sourceId: string };

export type PdfRequest = PdfRequestBody & { readonly id: number };

export type PdfResponse =
  | { readonly id: number; readonly ok: true; readonly source: OpenedSource }
  | { readonly id: number; readonly ok: true; readonly bytes: Uint8Array }
  | { readonly id: number; readonly ok: true }
  | {
      readonly id: number;
      readonly ok: false;
      readonly code: PdfErrorCode;
      readonly fileName?: string;
    };
