import type { CodecRequest, CodecResult } from '../engines/encoding/EncodingTypes';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the encoder and its Web Worker (spec § 6). */

export type EncodingRequestBody = { readonly type: 'run' } & CodecRequest;

export type EncodingRequestType = EncodingRequestBody['type'];

export type EncodingRequest = EncodingRequestBody & { readonly id: number };

export interface EncodingResults {
  /** A fault of the input (E2, E4–E6) is a result too: the page shows it in place. */
  readonly run: CodecResult;
}

/** Why a request gave no result at all: never the text of the input, never a stack. */
export type EncodingFailure =
  /** The browser cannot start a Web Worker (E10). */
  { readonly code: 'no-worker' } | CommonFailure<EncodingRequestType>;

export type EncodingResponse = WorkerResponse<CodecResult, EncodingFailure>;

export type EncodingWorkerMessage = WorkerStarted | EncodingResponse;
