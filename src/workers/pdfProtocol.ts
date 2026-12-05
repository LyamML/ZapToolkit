import type { PageRefData } from '../engines/pdf/PageRef';
import type { PdfErrorCode } from '../engines/pdf/PdfError';
import type { OpenedSource } from '../engines/pdf/PdfGateway';

/** Messages between the page and the PDF Web Worker, which implements `PdfGateway`. */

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
