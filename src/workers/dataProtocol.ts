import type { DataConversion, DataConvertRequest } from '../engines/data/DataConverter';
import type { DataErrorCode, DataErrorDetails } from '../engines/data/DataError';
import type { DecodedText, EncodingChoice } from '../engines/data/text/TextDecoding';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the data formats tool and its Web Worker (spec § 6). */

export type DataRequestBody =
  | ({ readonly type: 'convert' } & DataConvertRequest)
  /** The bytes of a file opened or dropped, decoded (spec § 2.8, A5). */
  | {
      readonly type: 'decode';
      readonly bytes: Uint8Array;
      readonly encoding: EncodingChoice;
    };

export type DataRequestType = DataRequestBody['type'];

export type DataRequest = DataRequestBody & { readonly id: number };

export interface DataResults {
  readonly convert: DataConversion;
  readonly decode: DecodedText;
}

/**
 * Why a request failed: the code of the engine and what its message needs (positions,
 * sizes, paths), never the text of a library or a stack.
 */
export type DataFailure =
  | { readonly code: DataErrorCode; readonly details: DataErrorDetails }
  /** The browser cannot start a Web Worker (E11). */
  | { readonly code: 'no-worker' }
  | CommonFailure<DataRequestType>;

export type DataResponse = WorkerResponse<DataResults[DataRequestType], DataFailure>;

export type DataWorkerMessage = WorkerStarted | DataResponse;
