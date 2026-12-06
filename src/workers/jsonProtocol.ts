import type { TypeScriptOptions } from '../engines/codegen/TypeScriptEmitter';
import type { FlatSeparator } from '../engines/json/JsonFlattener';
import type { JsonNode } from '../engines/json/JsonNode';
import type { DuplicateKey, JsonIssue } from '../engines/json/JsonParser';
import type { PathStep } from '../engines/json/JsonPaths';
import type { JsonIndent } from '../engines/json/JsonPrinter';
import type { RepairChange } from '../engines/json/JsonRepair';
import type { JsonTableData } from '../engines/json/JsonTable';
import type { SchemaDraft, SchemaIssueParams } from '../engines/json/SchemaValidator';

/** Messages between the JSON workshop and its Web Worker (spec § 3, § 4). */

/** The rewrites of the Text tab; each one is a single undo step. */
export type JsonTransform =
  'format' | 'minify' | 'flatten' | 'unflatten' | 'escape' | 'unescape' | 'repair';

export interface TransformOptions {
  readonly indent: JsonIndent;
  readonly sortKeys: boolean;
  readonly separator: FlatSeparator;
}

export interface SampleRequestOptions {
  readonly properties: 'required' | 'all';
  readonly arrayItems: number;
  /** Neutral words in the page's language (D-053 § 7). */
  readonly words: { readonly text: string; readonly email: string };
}

export type JsonRequestBody =
  | { readonly type: 'analyze'; readonly text: string }
  | {
      readonly type: 'transform';
      readonly text: string;
      readonly transform: JsonTransform;
      readonly options: TransformOptions;
    }
  | {
      readonly type: 'typescript';
      readonly text: string;
      readonly rootName: string;
      readonly options: TypeScriptOptions;
    }
  | { readonly type: 'schema'; readonly text: string }
  /** The tree, for the Tree tab only: a large tree costs time to send (U4). */
  | { readonly type: 'tree'; readonly text: string }
  /** The table of the array at `location`, or of the first array of objects found. */
  | { readonly type: 'table'; readonly text: string; readonly location?: readonly PathStep[] }
  | {
      readonly type: 'query';
      readonly text: string;
      readonly expression: string;
      readonly output: 'values' | 'paths';
    }
  | { readonly type: 'validate'; readonly text: string; readonly schema: string }
  | { readonly type: 'sample'; readonly schema: string; readonly options: SampleRequestOptions };

export type JsonRequestType = JsonRequestBody['type'];

export type JsonRequest = JsonRequestBody & { readonly id: number };

/** A range of the document's text: a value found by a query. */
export interface TextRange {
  readonly offset: number;
  readonly length: number;
}

/** A schema error, ready to show: the path, the rule and the line of the value. */
export interface SchemaIssueView {
  readonly keyword: string;
  readonly path: string;
  readonly params: SchemaIssueParams;
  /** From 1; missing when the value has no place in the text. */
  readonly line?: number;
}

export interface SchemaReportView {
  readonly valid: boolean;
  readonly draft: SchemaDraft;
  readonly draftFromSchema: boolean;
  readonly issues: readonly SchemaIssueView[];
  readonly total: number;
}

/** The analysis of a text, without its tree: the Tree tab asks for it (U4). */
export type AnalysisSummary =
  | { readonly status: 'empty' }
  | {
      readonly status: 'valid';
      readonly bytes: number;
      readonly duplicates: readonly DuplicateKey[];
    }
  | { readonly status: 'invalid'; readonly issue: JsonIssue; readonly bytes: number };

/** What each request gives back. */
export interface JsonResults {
  readonly analyze: {
    readonly analysis: AnalysisSummary;
    /** Lines of the text: the editor's margin is not counted while typing (spec § 3). */
    readonly lineCount: number;
    /** Invalid, and every fault is one "Repair" knows (spec E2). */
    readonly repairable: boolean;
  };
  readonly transform: { readonly text: string; readonly changes?: readonly RepairChange[] };
  /** `count`: declarations written, interfaces and aliases. */
  readonly typescript: { readonly code: string; readonly count: number };
  readonly schema: { readonly code: string };
  readonly tree: { readonly root: JsonNode };
  readonly table: {
    /** Missing: the document has no array of objects. */
    readonly table?: JsonTableData;
    /** The table shown is the first one found (the choice, if any, was not there). */
    readonly first: boolean;
  };
  readonly query: {
    /** The result as JSON text: an array of values or of paths. */
    readonly text: string;
    readonly count: number;
    /** Where the values are in the document, to mark them (a thousand at most). */
    readonly ranges: readonly TextRange[];
  };
  readonly validate: { readonly report: SchemaReportView };
  readonly sample: {
    readonly text: string;
    readonly report: SchemaReportView;
    /** Cut to stay small (EXAMPLE_LIMITS): the page says so. */
    readonly truncated: boolean;
  };
}

/** Why a request failed: a code and what the message needs, never content or a stack. */
export type JsonFailure =
  | { readonly code: 'too-large'; readonly bytes: number; readonly which: 'document' | 'schema' }
  | { readonly code: 'too-deep'; readonly which: 'document' | 'schema' }
  | {
      readonly code: 'invalid-json';
      readonly issue: JsonIssue;
      readonly which: 'document' | 'schema';
    }
  | { readonly code: 'empty'; readonly which: 'document' | 'schema' }
  | { readonly code: 'forbidden-key'; readonly key: string }
  | { readonly code: 'flat-conflict'; readonly key: string; readonly lines: readonly number[] }
  | { readonly code: 'not-flat' }
  | { readonly code: 'flat-ambiguous'; readonly key: string }
  | { readonly code: 'not-escaped' }
  | { readonly code: 'not-repairable' }
  | { readonly code: 'query-syntax'; readonly column: number }
  | { readonly code: 'external-ref'; readonly ref: string }
  | { readonly code: 'schema-invalid' }
  | { readonly code: 'schema-loop' }
  /** Past the time limit: the worker was stopped (spec E9, E12, E16). */
  | { readonly code: 'timeout'; readonly kind: JsonRequestType }
  /** The worker could not start or crashed. */
  | { readonly code: 'worker-failed' }
  /** The browser cannot start a Web Worker (spec E10). */
  | { readonly code: 'no-worker' }
  /** A newer request of the same kind took its place. */
  | { readonly code: 'superseded' };

export type JsonResponse =
  | { readonly id: number; readonly ok: true; readonly result: JsonResults[JsonRequestType] }
  | { readonly id: number; readonly ok: false; readonly failure: JsonFailure };

/** Sent as soon as the worker takes a request up: its time limit starts then. */
export interface JsonStarted {
  readonly id: number;
  readonly kind: 'started';
}

export type JsonWorkerMessage = JsonStarted | JsonResponse;
