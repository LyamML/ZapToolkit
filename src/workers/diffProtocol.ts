import type { JsonDiff } from '../engines/diff/JsonDiff';
import type { DiffOptions, TextDiff } from '../engines/diff/TextDiff';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the diff checker and its Web Worker. */

export type DiffRequestBody =
  | {
      readonly type: 'compare';
      readonly mode: 'text';
      readonly old: string;
      readonly new: string;
      readonly options: DiffOptions;
    }
  | { readonly type: 'compare'; readonly mode: 'json'; readonly old: string; readonly new: string };

export type DiffRequestType = DiffRequestBody['type'];

export type DiffRequest = DiffRequestBody & { readonly id: number };

/** The comparison of two texts, or of two JSON documents (an invalid one included). */
export type DiffOutcome =
  | { readonly mode: 'text'; readonly diff: TextDiff }
  | { readonly mode: 'json'; readonly diff: JsonDiff };

export interface DiffResults {
  readonly compare: DiffOutcome;
}

/** Why a request gave no result: never the texts compared, never a stack. */
export type DiffFailure =
  /** The browser cannot start a Web Worker. */
  { readonly code: 'no-worker' } | CommonFailure<DiffRequestType>;

export type DiffResponse = WorkerResponse<DiffOutcome, DiffFailure>;

export type DiffWorkerMessage = WorkerStarted | DiffResponse;
