import type { GeneratedFile } from '../engines/codegen/CodeEmitter';
import type {
  DeclarationCounts,
  ReadLoss,
  SourcePosition,
} from '../engines/codegen/read/Declarations';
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
    readonly losses: readonly ReadLoss[];
    readonly counts?: DeclarationCounts;
    readonly typeNames: readonly string[];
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
  /** Code with no class, interface or record (E8). */
  | { readonly code: 'no-declaration' }
  /** A declaration that could not be read, and nothing else: where it breaks. */
  | { readonly code: 'invalid-source'; readonly position: SourcePosition }
  /** The grammar of the language could not be loaded (E9). */
  | { readonly code: 'reader-unavailable' }
  /** A JSON Schema that is not one; `name`: a `type` no schema has. */
  | { readonly code: 'invalid-schema'; readonly name?: string }
  /** References of a JSON Schema that unfold into types too large to write. */
  | { readonly code: 'too-complex' }
  /** The browser cannot start a Web Worker. */
  | { readonly code: 'no-worker' }
  | CommonFailure<CodegenRequestType>;

export type CodegenResponse = WorkerResponse<CodegenResults[CodegenRequestType], CodegenFailure>;

export type CodegenWorkerMessage = WorkerStarted | CodegenResponse;
