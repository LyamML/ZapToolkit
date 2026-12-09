import type { PdfErrorCode } from '../engines/pdf/PdfError';
import type { RedactErrorCode } from '../engines/pdf/redact/RedactError';
import type { RedactDocumentSummary } from '../engines/pdf/redact/PdfRedactDocument';
import type { RedactionPlan } from '../engines/pdf/redact/RedactionPlan';
import type { RedactedPage, RedactionProgress } from '../engines/pdf/redact/RedactionWriter';
import type { KeptText, VerificationProblem } from '../engines/pdf/redact/RedactionVerifier';
import type { ScrubReport } from '../engines/pdf/redact/DocumentScrubber';
import type { TextHit } from '../engines/pdf/redact/TextSearch';
import type {
  CommonFailure,
  WorkerProgress,
  WorkerResponse,
  WorkerStarted,
} from './RequestWorkerClient';

/** Messages between "Redact a PDF" and its Web Worker (spec `pdf-redact.md` § 5). */

export type PdfRedactRequestBody =
  /** Reads the file; the worker keeps it for the requests that follow. */
  | { readonly type: 'open'; readonly name: string; readonly bytes: ArrayBuffer }
  | { readonly type: 'search'; readonly query: string; readonly matchCase: boolean }
  | { readonly type: 'redact'; readonly plan: RedactionPlan };

export type PdfRedactRequestType = PdfRedactRequestBody['type'];

export type PdfRedactRequest = PdfRedactRequestBody & { readonly id: number };

/** What the page needs to know of a document it just opened. */
export interface OpenedDocument extends RedactDocumentSummary {
  /** Some page has a text layer to search (A3). */
  readonly hasText: boolean;
}

/** The verified file and what the result panel says about it. */
export interface RedactedFile {
  readonly bytes: ArrayBuffer;
  readonly pages: readonly RedactedPage[];
  readonly scrubbed: ScrubReport;
  readonly kept: readonly KeptText[];
}

export interface PdfRedactResults {
  readonly open: OpenedDocument;
  readonly search: readonly TextHit[];
  readonly redact: RedactedFile;
}

/**
 * Why a request failed: a code, plus the file name or what the verification found. Never a
 * stack, never the content of the PDF.
 */
export type PdfRedactFailure =
  | { readonly code: PdfErrorCode; readonly fileName: string | undefined }
  | {
      readonly code: RedactErrorCode;
      /** What the check of the written file found (E6), the only case that carries texts. */
      readonly problems: readonly VerificationProblem[];
    }
  /** A request came before a document was open. */
  | { readonly code: 'no-document' }
  | CommonFailure<PdfRedactRequestType>;

/** Sent while a redaction runs: the page shows it and the client counts its time limits by it. */
export interface RedactProgressMessage extends WorkerProgress {
  readonly progress: RedactionProgress;
}

export type PdfRedactResponse = WorkerResponse<
  PdfRedactResults[PdfRedactRequestType],
  PdfRedactFailure
>;

export type PdfRedactWorkerMessage = WorkerStarted | RedactProgressMessage | PdfRedactResponse;
