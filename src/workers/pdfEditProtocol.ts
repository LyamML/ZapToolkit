import type { EditPlan, FontSelection } from '../engines/pdf/edit/EditPlan';
import type { PdfEditErrorCode } from '../engines/pdf/edit/PdfEditError';
import type { RemnantPlace } from '../engines/pdf/edit/RemnantFinder';
import type {
  DocumentSummary,
  FontCheck,
  PageText,
  SearchMatch,
} from '../engines/pdf/edit/PdfEditorDocument';
import type { PdfErrorCode } from '../engines/pdf/PdfError';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the PDF editor and its Web Worker (spec § 4). */

export type PdfEditRequestBody =
  /** Reads the file; the worker keeps it for the requests that follow. */
  | { readonly type: 'open'; readonly name: string; readonly bytes: ArrayBuffer }
  | { readonly type: 'words'; readonly page: number }
  | { readonly type: 'check'; readonly font: FontSelection; readonly text: string }
  | { readonly type: 'search'; readonly query: string }
  | { readonly type: 'save'; readonly plan: EditPlan };

export type PdfEditRequestType = PdfEditRequestBody['type'];

export type PdfEditRequest = PdfEditRequestBody & { readonly id: number };

export interface PdfEditResults {
  readonly open: DocumentSummary;
  readonly words: PageText;
  readonly check: FontCheck;
  readonly search: readonly SearchMatch[];
  /** The file, and where outside the pages a removed word is still found. */
  readonly save: { readonly bytes: ArrayBuffer; readonly remnants: readonly RemnantPlace[] };
}

/** Why a request failed: a code and the file name, never content or a stack. */
export type PdfEditFailure =
  | { readonly code: PdfErrorCode; readonly fileName: string | undefined }
  | { readonly code: PdfEditErrorCode; readonly character: string | undefined }
  /** A request came before a document was open. */
  | { readonly code: 'no-document' }
  | CommonFailure<PdfEditRequestType>;

export type PdfEditResponse = WorkerResponse<PdfEditResults[PdfEditRequestType], PdfEditFailure>;

export type PdfEditWorkerMessage = WorkerStarted | PdfEditResponse;
