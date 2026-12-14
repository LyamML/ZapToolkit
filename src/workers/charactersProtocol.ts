import type { CleanAction, CleanResult } from '../engines/unicode/TextCleaner';
import type { TextAnalysis } from '../engines/unicode/TextInspector';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the character inspector and its Web Worker. */

export type CharactersRequestBody =
  | { readonly type: 'inspect'; readonly text: string }
  | { readonly type: 'clean'; readonly text: string; readonly action: CleanAction };

export type CharactersRequestType = CharactersRequestBody['type'];

export type CharactersRequest = CharactersRequestBody & { readonly id: number };

export interface CharactersResults {
  readonly inspect: TextAnalysis;
  readonly clean: CleanResult;
}

/** Why a request gave no result: never the text, never a stack. */
export type CharactersFailure =
  /** The browser cannot start a Web Worker. */
  { readonly code: 'no-worker' } | CommonFailure<CharactersRequestType>;

export type CharactersResponse = WorkerResponse<
  CharactersResults[CharactersRequestType],
  CharactersFailure
>;

export type CharactersWorkerMessage = WorkerStarted | CharactersResponse;
