import type { GeneratedFile } from '../engines/codegen/CodeEmitter';
import type { ConvertRequest } from '../engines/codegen/TypeConverter';
import type { JsonIssue } from '../engines/json/JsonParser';
import type { CommonFailure, WorkerResponse, WorkerStarted } from './RequestWorkerClient';

/** Messages between the type converter and its Web Worker (spec § 3). */

export type CodegenRequestBody = { readonly type: 'convert' } & ConvertRequest;

export type CodegenRequestType = CodegenRequestBody['type'];

export type CodegenRequest = CodegenRequestBody & { readonly id: number };

export interface CodegenResults {
  readonly convert: {
    readonly files: readonly GeneratedFile[];
    readonly types: number;
  };
}

/** Why a conversion failed: a code and what the message needs, never content or a stack. */
export type CodegenFailure =
  | { readonly code: 'empty' }
  | { readonly code: 'invalid-json'; readonly issue: JsonIssue }
  | { readonly code: 'too-large'; readonly bytes: number }
  | { readonly code: 'too-deep' }
  | { readonly code: 'too-many-classes'; readonly count: number }
  | { readonly code: 'too-many-fields'; readonly count: number }
  | { readonly code: 'output-too-large'; readonly bytes: number }
  /** The browser cannot start a Web Worker. */
  | { readonly code: 'no-worker' }
  | CommonFailure<CodegenRequestType>;

export type CodegenResponse = WorkerResponse<CodegenResults[CodegenRequestType], CodegenFailure>;

export type CodegenWorkerMessage = WorkerStarted | CodegenResponse;
