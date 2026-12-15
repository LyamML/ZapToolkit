import type { CleanOptions, CleanOutcome } from '../engines/text-clean/CleanOptions';
import type { CleanPreview } from '../engines/text-clean/CleanPreview';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the text cleaner and its Web Worker. */

export interface TextCleanRequestBody {
  readonly type: 'clean';
  readonly text: string;
  readonly options: CleanOptions;
}

export type TextCleanRequestType = TextCleanRequestBody['type'];

export type TextCleanRequest = TextCleanRequestBody & { readonly id: number };

/** The cleaned text, what each step changed, and the lines changed to show. */
export interface CleanReport extends CleanOutcome {
  readonly preview: CleanPreview;
}

export interface TextCleanResults {
  readonly clean: CleanReport;
}

/** Why a request gave no result: never the text, never a stack. */
export type TextCleanFailure =
  /** The browser cannot start a Web Worker. */
  { readonly code: 'no-worker' } | CommonFailure<TextCleanRequestType>;

export type TextCleanResponse = WorkerResponse<CleanReport, TextCleanFailure>;

export type TextCleanWorkerMessage = WorkerStarted | TextCleanResponse;
