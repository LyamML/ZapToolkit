import { ExampleSampler } from '../engines/codegen/ExampleSampler';
import { JsonSchemaEmitter } from '../engines/codegen/JsonSchemaEmitter';
import { TypeInferrer } from '../engines/codegen/TypeInferrer';
import { TypeScriptEmitter } from '../engines/codegen/TypeScriptEmitter';
import { escapeJson, unescapeJson } from '../engines/json/JsonEscaper';
import { JsonError } from '../engines/json/JsonError';
import { flattenJson, unflattenJson } from '../engines/json/JsonFlattener';
import type { JsonNode } from '../engines/json/JsonNode';
import { analyzeJson, type JsonAnalysis } from '../engines/json/JsonParser';
import { normalizedPath, shortPath } from '../engines/json/JsonPaths';
import { printJson } from '../engines/json/JsonPrinter';
import { JsonQueryError, type JsonQueryEngine } from '../engines/json/JsonQueryEngine';
import { repairJson } from '../engines/json/JsonRepair';
import {
  SchemaError,
  type SchemaReport,
  type SchemaValidator,
} from '../engines/json/SchemaValidator';
import { LineIndex } from '../engines/json/LineIndex';
import { tableAt, tableOf } from '../engines/json/JsonTable';
import type {
  AnalysisSummary,
  JsonFailure,
  JsonRequest,
  JsonRequestBody,
  JsonRequestType,
  JsonResponse,
  JsonResults,
  SchemaReportView,
  TextRange,
} from './jsonProtocol';

/** Values found by a query that are marked in the document, at most. */
export const MAX_RANGES = 1000;

/** The libraries only the Query and Schema tabs need, loaded the first time (spec § 3). */
export interface JsonLibraries {
  queryEngine(): Promise<JsonQueryEngine>;
  schemaValidator(): Promise<SchemaValidator>;
}

/** A failure the host raises on purpose; it crosses back as it is. */
class Failure extends Error {
  constructor(readonly failure: JsonFailure) {
    super(failure.code);
  }
}

type Which = 'document' | 'schema';

/** The last text read, with its analysis: each tab asks again with the same text. */
interface Cached {
  readonly text: string;
  readonly analysis: JsonAnalysis;
}

/**
 * Runs inside the JSON Web Worker: parses, rewrites, queries and validates there, so a
 * large or crafted document never freezes the page; the page stops the worker past its
 * time limit. Only results and failure codes cross back, never a stack trace.
 */
export class JsonWorkerHost {
  private readonly cache: Record<Which, Cached | undefined> = {
    document: undefined,
    schema: undefined,
  };

  constructor(
    private readonly libraries: JsonLibraries,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Loads the libraries a kind of request needs, before the worker says it started: the
   * time limit then counts the work, not the download. A failed load is left to `handle`,
   * which reports it.
   */
  async prepare(type: JsonRequestType): Promise<void> {
    try {
      if (type === 'query') {
        await this.libraries.queryEngine();
      } else if (type === 'validate' || type === 'sample') {
        await this.libraries.schemaValidator();
      }
    } catch {
      // Reported by `handle`.
    }
  }

  async handle(request: JsonRequest): Promise<JsonResponse> {
    try {
      return { id: request.id, ok: true, result: await this.run(request) };
    } catch (error) {
      return { id: request.id, ok: false, failure: failureOf(error) };
    }
  }

  private async run(body: JsonRequestBody): Promise<JsonResults[keyof JsonResults]> {
    switch (body.type) {
      case 'analyze':
        return this.analyze(body.text);
      case 'transform':
        return this.transform(body);
      case 'typescript': {
        const model = new TypeInferrer().infer(this.root(body.text, 'document'), body.rootName);
        return {
          code: new TypeScriptEmitter().emit(model, body.options),
          // The alias of a root that is not an object (`type Root = Tool[]`) counts too.
          count: model.shapes.length + (model.root.kind === 'object' ? 0 : 1),
        };
      }
      case 'schema': {
        const model = new TypeInferrer().infer(this.root(body.text, 'document'), 'Root');
        return { code: new JsonSchemaEmitter().emit(model) };
      }
      case 'tree':
        return { root: this.root(body.text, 'document') };
      case 'table':
        return this.table(body);
      case 'query':
        return this.query(body);
      case 'validate': {
        const validator = await this.libraries.schemaValidator();
        const document = this.root(body.text, 'document');
        const schema = this.root(body.schema, 'schema');
        return { report: view(validator.validate(document, schema), new LineIndex(body.text)) };
      }
      case 'sample':
        return this.sample(body);
    }
  }

  private analyze(text: string): JsonResults['analyze'] {
    const analysis = this.read(text, 'document');
    const repairable = analysis.status === 'invalid' && repairJson(text) !== undefined;
    return { analysis: summaryOf(analysis), repairable, lineCount: lineCountOf(text) };
  }

  private table(body: JsonRequestBody & { type: 'table' }): JsonResults['table'] {
    const root = this.root(body.text, 'document');
    const first = tableOf(root);
    const chosen = body.location === undefined ? undefined : tableAt(root, body.location);
    if (chosen !== undefined) {
      // The array chosen in the tree may be the first one found: no way back to offer then.
      const same = JSON.stringify(chosen.location) === JSON.stringify(first?.location);
      return { table: chosen, first: same };
    }
    return first === undefined ? { first: true } : { table: first, first: true };
  }

  /** Reads a text once; limits are checked before parsing (spec § 3). */
  private read(text: string, which: Which): JsonAnalysis {
    const cached = this.cache[which];
    if (cached?.text === text) {
      return cached.analysis;
    }
    let analysis: JsonAnalysis;
    try {
      analysis = analyzeJson(text);
    } catch (error) {
      if (error instanceof JsonError && error.code === 'too-large') {
        throw new Failure({ code: 'too-large', bytes: error.details.bytes ?? 0, which });
      }
      if (error instanceof JsonError && error.code === 'too-deep') {
        throw new Failure({ code: 'too-deep', which });
      }
      throw error;
    }
    this.cache[which] = { text, analysis };
    return analysis;
  }

  /** The tree of a text that must be valid JSON. */
  private root(text: string, which: Which): JsonNode {
    const analysis = this.read(text, which);
    if (analysis.status === 'empty') {
      throw new Failure({ code: 'empty', which });
    }
    if (analysis.status === 'invalid') {
      throw new Failure({ code: 'invalid-json', issue: analysis.issue, which });
    }
    return analysis.root;
  }

  private transform(body: JsonRequestBody & { type: 'transform' }): JsonResults['transform'] {
    const { text, options } = body;
    switch (body.transform) {
      case 'format':
        return {
          text: printJson(this.root(text, 'document'), {
            indent: options.indent,
            sortKeys: options.sortKeys,
          }),
        };
      case 'minify':
        return { text: printJson(this.root(text, 'document'), { sortKeys: options.sortKeys }) };
      case 'flatten':
        return {
          text: printJson(flattenJson(this.root(text, 'document'), options.separator), {
            indent: options.indent,
          }),
        };
      case 'unflatten': {
        const lines = new LineIndex(text);
        const rebuilt = unflattenJson(
          this.root(text, 'document'),
          options.separator,
          (offset) => lines.at(offset).line,
        );
        return { text: printJson(rebuilt, { indent: options.indent }) };
      }
      case 'escape':
        this.root(text, 'document');
        return { text: escapeJson(text) };
      case 'unescape':
        return { text: unescapeJson(text) };
      case 'repair': {
        const repaired = repairJson(text);
        if (repaired === undefined) {
          throw new Failure({ code: 'not-repairable' });
        }
        return { text: repaired.text, changes: repaired.changes };
      }
    }
  }

  private async query(body: JsonRequestBody & { type: 'query' }): Promise<JsonResults['query']> {
    const engine = await this.libraries.queryEngine();
    const root = this.root(body.text, 'document');
    const matches = engine.query(root, body.expression);
    const items: JsonNode[] =
      body.output === 'values'
        ? matches.map((match) => match.node)
        : matches.map((match) => stringValue(normalizedPath(match.location)));
    const ranges: TextRange[] = matches
      .slice(0, MAX_RANGES)
      .map(({ node }) => ({ offset: node.offset, length: node.length }));
    return {
      text: printJson({ kind: 'array', items, offset: 0, length: 0 }, { indent: 2 }),
      count: matches.length,
      ranges,
    };
  }

  private async sample(body: JsonRequestBody & { type: 'sample' }): Promise<JsonResults['sample']> {
    const schema = this.root(body.schema, 'schema');
    const { text, truncated } = new ExampleSampler({ ...body.options, now: this.now() }).sample(
      schema,
    );
    const analysis = analyzeJson(text);
    if (analysis.status !== 'valid') {
      throw new Error('The example is not valid JSON');
    }
    const validator = await this.libraries.schemaValidator();
    const report = view(validator.validate(analysis.root, schema), new LineIndex(text));
    return { text, report, truncated };
  }
}

/** The analysis without its tree. */
function summaryOf(analysis: JsonAnalysis): AnalysisSummary {
  switch (analysis.status) {
    case 'valid':
      return { status: 'valid', bytes: analysis.bytes, duplicates: analysis.duplicates };
    case 'invalid':
      return { status: 'invalid', issue: analysis.issue, bytes: analysis.bytes };
    case 'empty':
      return { status: 'empty' };
  }
}

const NEWLINE = 10;

function lineCountOf(text: string): number {
  let lines = 1;
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === NEWLINE) lines += 1;
  }
  return lines;
}

function stringValue(value: string): JsonNode {
  return { kind: 'string', value, raw: JSON.stringify(value), offset: 0, length: 0 };
}

/** Paths in their short form, offsets turned into lines. */
function view(report: SchemaReport, lines: LineIndex): SchemaReportView {
  return {
    valid: report.valid,
    draft: report.draft,
    draftFromSchema: report.draftFromSchema,
    total: report.total,
    issues: report.issues.map((issue) => ({
      keyword: issue.keyword,
      path: shortPath(issue.location),
      params: issue.params,
      ...(issue.offset === undefined ? {} : { line: lines.at(issue.offset).line }),
    })),
  };
}

function failureOf(error: unknown): JsonFailure {
  if (error instanceof Failure) {
    return error.failure;
  }
  if (error instanceof JsonQueryError) {
    return { code: 'query-syntax', column: error.column };
  }
  if (error instanceof SchemaError) {
    switch (error.code) {
      case 'external-ref':
        return { code: 'external-ref', ref: error.ref ?? '' };
      case 'schema-loop':
        return { code: 'schema-loop' };
      default:
        return { code: 'schema-invalid' };
    }
  }
  if (error instanceof JsonError) {
    switch (error.code) {
      case 'too-large':
        return { code: 'too-large', bytes: error.details.bytes ?? 0, which: 'document' };
      case 'too-deep':
        return { code: 'too-deep', which: 'document' };
      case 'flat-ambiguous':
        return { code: 'flat-ambiguous', key: error.details.key ?? '' };
      case 'forbidden-key':
        return { code: 'forbidden-key', key: error.details.key ?? '' };
      case 'flat-conflict':
        return {
          code: 'flat-conflict',
          key: error.details.key ?? '',
          lines: error.details.lines ?? [],
        };
      case 'not-flat':
        return { code: 'not-flat' };
      case 'not-escaped':
        return { code: 'not-escaped' };
      default:
        break;
    }
  }
  return { code: 'worker-failed' };
}
