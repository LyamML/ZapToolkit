import type { GeneratedFile } from '../../engines/codegen/CodeEmitter';
import type { FieldNames } from '../../engines/codegen/ModelNaming';
import {
  SOURCE_READ_DEFAULTS,
  type DeclarationCounts,
  type ReadLoss,
  type SourceReadOptions,
} from '../../engines/codegen/read/Declarations';
import {
  detectSource,
  type DetectedSource,
  type SourceLanguage,
} from '../../engines/codegen/read/SourceDetector';
import {
  defaultOptions,
  READ_DEFAULTS,
  targetsFor,
  type ReadOptions,
  type TargetChoice,
  type TargetLanguage,
  type TargetOptions,
} from '../../engines/codegen/TypeConverter';
import type { JsonIssue } from '../../engines/json/JsonParser';
import type { Store } from '../../ui/store';
import type {
  CodegenFailure,
  CodegenRequestBody,
  CodegenResults,
} from '../../workers/codegenProtocol';
import { CodegenWorkerError } from '../../workers/CodegenWorkerClient';

/** Pause in typing before the text is converted again (spec 2.1, point 3). */
export const TYPING_PAUSE_MS = 250;

/** What the session asks the worker; `CodegenWorkerClient` in the page, a fake in tests. */
export interface CodegenRequester {
  request(
    body: CodegenRequestBody & { readonly type: 'convert' },
  ): Promise<CodegenResults['convert']>;
}

/** A failure the page tells: the worker's, or one of opening a file. */
export type ConverterFailure =
  CodegenFailure | { readonly code: 'not-text' } | { readonly code: 'first-only' };

type AllOptions = { readonly [L in TargetLanguage]: TargetOptions[L] };

/** The output on screen: the files of the last conversion that worked. */
export interface ConverterOutput {
  readonly source: SourceLanguage;
  readonly target: TargetLanguage;
  readonly files: readonly GeneratedFile[];
  readonly types: number;
  /** What the code read loses on the way (spec 2.2, point 4). */
  readonly losses: readonly ReadLoss[];
  /** The declarations read from code, for the status line. */
  readonly counts?: DeclarationCounts | undefined;
  /** The types, main type first: the "Main type" list of the example JSON. */
  readonly typeNames: readonly string[];
}

export interface ConverterState {
  readonly text: string;
  /** The language of the text; missing when it is none Zap reads (spec 2.5, points 4 and 5). */
  readonly source: SourceLanguage | undefined;
  /** What the detection said of the text last time it looked. */
  readonly detected: DetectedSource;
  /** "From" chosen by hand: it holds, without detection, until the text is emptied. */
  readonly sourceChosen: boolean;
  /**
   * The language a file's extension or an example gave (D-060 § 3): it holds, without
   * detection, until the text is edited. A `.json` gives none: it may be data or a schema.
   */
  readonly sourceGiven: boolean;
  /** The target shown: the one preferred, or the source's own when it cannot have it. */
  readonly target: TargetLanguage;
  /**
   * The target chosen in "To", by an alias or by ⇄: a source that passes by (a JSON missing
   * a brace, a paste of code) does not change it.
   */
  readonly preferred: TargetLanguage;
  /** The direction before ⇄: back to its source (Ctrl Z), the text gets its target back. */
  readonly beforeSwap?: Direction | undefined;
  readonly options: AllOptions;
  readonly rootName: string;
  readonly read: ReadOptions;
  /** "Reading the Java". */
  readonly sourceRead: SourceReadOptions;
  /** "Field names" of a source in code (spec A8). */
  readonly fieldNames: FieldNames;
  /** Missing while nothing was converted, or once the text is empty (E2). */
  readonly output?: ConverterOutput | undefined;
  /** The output no longer matches the text: it is the last valid version (E1). */
  readonly stale: boolean;
  /** The fault of an invalid JSON (E1). */
  readonly issue?: JsonIssue | undefined;
  /** Too large, too deep, too many classes, too long, no worker (E3 to E6, E8 to E10). */
  readonly failure?: ConverterFailure | undefined;
  /** A line about the file opened (E7, several files). */
  readonly notice?: ConverterFailure | undefined;
  readonly pending: boolean;
  /** The file chosen, by name, in "separate files": a new class before it does not move it. */
  readonly fileName?: string | undefined;
}

/** The file on screen: the one chosen, or the first when it is gone. */
export function shownFile(state: ConverterState): GeneratedFile | undefined {
  const files = state.output?.files ?? [];
  return files.find((file) => file.name === state.fileName) ?? files[0];
}

/** A direction of conversion: "Java to example JSON". */
export interface Direction {
  readonly source: SourceLanguage;
  readonly target: TargetLanguage;
}

/** The targets Zap also reads, as the source they become. */
const READ_TARGETS: ReadonlyMap<TargetLanguage, SourceLanguage> = new Map([
  ['json-example', 'json'],
  ['java', 'java'],
  ['typescript', 'typescript'],
  ['json-schema', 'json-schema'],
]);

/**
 * The reverse of a direction, when Zap reads what it writes: an example JSON is read as a
 * JSON, Java, TypeScript and JSON Schema as themselves. Kotlin, C#, Python, Go and Zod are
 * not read yet: no reverse.
 */
export function reverseOf(direction: Direction): Direction | undefined {
  const { source, target } = direction;
  const nextSource = READ_TARGETS.get(target);
  if (nextSource === undefined) return undefined;
  const nextTarget: TargetLanguage = source === 'json' ? 'json-example' : source;
  return targetsFor(nextSource).includes(nextTarget)
    ? { source: nextSource, target: nextTarget }
    : undefined;
}

/** What ⇄ puts in place: the reverse direction and the output as the new source. */
export interface SwapPlan extends Direction {
  readonly text: string;
}

/** ⇄ needs an output that is that of the text and of the direction shown. */
export function swapPlan(state: ConverterState): SwapPlan | undefined {
  const { output, source } = state;
  if (output === undefined || source === undefined || state.stale || state.pending) {
    return undefined;
  }
  if (output.source !== source || output.target !== state.target) return undefined;
  const reverse = reverseOf({ source, target: state.target });
  if (reverse === undefined) return undefined;
  return { ...reverse, text: output.files.map((file) => file.content).join('\n') };
}

export interface ConverterStart {
  readonly text: string;
  readonly target: TargetLanguage;
}

/** Every language starts with its own defaults (D-055 § 3). */
const ALL_DEFAULTS: AllOptions = {
  typescript: defaultOptions('typescript'),
  java: defaultOptions('java'),
  kotlin: defaultOptions('kotlin'),
  csharp: defaultOptions('csharp'),
  python: defaultOptions('python'),
  go: defaultOptions('go'),
  'json-schema': defaultOptions('json-schema'),
  zod: defaultOptions('zod'),
  'json-example': defaultOptions('json-example'),
};

/** The target a new source starts with, when the one shown is not one of its targets. */
function targetFor(source: SourceLanguage, target: TargetLanguage): TargetLanguage {
  if (targetsFor(source).includes(target)) return target;
  // From code, the mockup proposes the example JSON (screen "Java to example JSON").
  return source === 'json' ? 'java' : 'json-example';
}

function sourceOf(detected: DetectedSource): SourceLanguage | undefined {
  return detected.kind === 'source' ? detected.language : undefined;
}

/** A line that starts a declaration of code: `interface`, `public class`, `import`… */
const CODE_LINE =
  /^[ \t]*(?:(?:export|declare|default|public|private|protected|abstract|final|static|sealed)[ \t]+){0,4}(?:interface|type|class|enum|record|import|package)\b/m;

/**
 * A JSON being typed, a brace or a bracket missing: it starts or ends like one, and no
 * line declares code. A source already JSON stays so, and its fault is shown.
 */
function looksLikeJson(text: string): boolean {
  const trimmed = text.trim();
  return /^[[{"]/.test(trimmed) || (/[\]}]$/.test(trimmed) && !CODE_LINE.test(trimmed));
}

/**
 * The state of the type converter: the source and its language, the target and its
 * options. It asks the worker for a conversion after a pause in typing, or at once when a
 * choice changes; the output of the last valid text stays on screen while the text is
 * broken. The language of the text is detected, unless "From" was chosen by hand.
 */
export class TypeConverterSession implements Store<ConverterState> {
  private state: ConverterState;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The latest request: an older answer is dropped. */
  private ticket = 0;
  private disposed = false;
  private started = false;
  /** The last text detected as a schema that gave no type: read as a JSON. */
  private notSchema: string | undefined;

  constructor(
    private readonly worker: CodegenRequester,
    start: ConverterStart,
  ) {
    const detected = detectSource(start.text);
    const source = sourceOf(detected);
    this.state = {
      text: start.text,
      source,
      detected,
      sourceChosen: false,
      sourceGiven: false,
      target: targetFor(source ?? 'json', start.target),
      preferred: start.target,
      options: ALL_DEFAULTS,
      rootName: 'Root',
      read: READ_DEFAULTS,
      sourceRead: SOURCE_READ_DEFAULTS,
      fieldNames: 'json',
      stale: false,
      pending: false,
    };
  }

  /**
   * Asks for the first conversion. Apart from the constructor, so that a session React
   * builds and throws away never sends anything to the worker. Only the first call counts.
   */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.convert();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): ConverterState {
    return this.state;
  }

  /** Typing: detected and converted after a pause. */
  setText(text: string): void {
    if (text === this.state.text) return;
    this.update({ text, notice: undefined, sourceGiven: false, pending: true });
    this.convertLater();
  }

  /**
   * A file opened, an example, a JSON from the workshop: converted at once. A "From"
   * chosen by hand no longer holds: the language is detected again, starting from the
   * one given (a `.json` file stays a JSON while it looks like one).
   */
  replaceText(text: string, source?: SourceLanguage): void {
    this.update(
      source === undefined
        ? { text, notice: undefined, sourceChosen: false, sourceGiven: false }
        : {
            text,
            notice: undefined,
            source,
            detected: { kind: 'source', language: source },
            sourceChosen: false,
            sourceGiven: source !== 'json',
            target: targetFor(source, this.state.preferred),
          },
    );
    this.convert();
  }

  /** "From" chosen by hand: detection stops until the text is emptied. */
  setSource(source: SourceLanguage): void {
    this.update({
      source,
      sourceChosen: true,
      sourceGiven: false,
      target: targetFor(source, this.state.preferred),
      beforeSwap: undefined,
    });
    this.convert();
  }

  /** "To", or an alias; a target the source cannot have is refused. */
  setTarget(target: TargetLanguage): void {
    if (!targetsFor(this.state.source ?? 'json').includes(target)) return;
    if (target === this.state.target && target === this.state.preferred) return;
    this.update({ target, preferred: target, beforeSwap: undefined });
    this.convert();
  }

  /**
   * ⇄ (spec A13): the reverse direction, with the output as the new source. The page puts
   * the text in the editor first, so that Ctrl Z brings the old one back; detection then
   * follows the text, as after a paste.
   */
  applySwap(plan: SwapPlan): void {
    const { source, target } = this.state;
    this.update({
      beforeSwap: source === undefined ? undefined : { source, target },
      text: plan.text,
      source: plan.source,
      detected: { kind: 'source', language: plan.source },
      sourceChosen: false,
      sourceGiven: false,
      target: plan.target,
      preferred: plan.target,
      notice: undefined,
    });
    this.convert();
  }

  /** Options of one language; those of the others are kept for the session (A1). */
  changeOptions<L extends TargetLanguage>(target: L, change: Partial<TargetOptions[L]>): void {
    const options = {
      ...this.state.options,
      [target]: { ...this.state.options[target], ...change },
    };
    this.update({ options });
    if (target === this.state.target) this.convert();
  }

  setRootName(rootName: string): void {
    this.update({ rootName, pending: true });
    this.convertLater();
  }

  changeRead(change: Partial<ReadOptions>): void {
    this.update({ read: { ...this.state.read, ...change } });
    this.convert();
  }

  changeSourceRead(change: Partial<SourceReadOptions>): void {
    this.update({ sourceRead: { ...this.state.sourceRead, ...change } });
    this.convert();
  }

  setFieldNames(fieldNames: FieldNames): void {
    this.update({ fieldNames });
    this.convert();
  }

  selectFile(fileName: string): void {
    this.update({ fileName });
  }

  showNotice(notice: ConverterFailure | undefined): void {
    this.update({ notice });
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }

  private convertLater(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.convert();
    }, TYPING_PAUSE_MS);
  }

  /** Looks at the text again, unless "From" was chosen; an empty text forgets the choice. */
  private detect(): void {
    const { text, sourceChosen, sourceGiven, preferred } = this.state;
    if (text.trim() === '') {
      this.update({ sourceChosen: false, sourceGiven: false, detected: { kind: 'empty' } });
      return;
    }
    if (sourceChosen || sourceGiven) return;
    const detected = this.detected(text);
    const source = sourceOf(detected);
    const back = this.state.beforeSwap;
    if (back !== undefined && source === back.source) {
      // The text before ⇄ again: its direction with it.
      this.update({
        detected,
        source,
        target: back.target,
        preferred: back.target,
        beforeSwap: undefined,
      });
      return;
    }
    // A text Zap does not read shows the targets of a JSON (mockup, "Language not recognised").
    this.update({ detected, source, target: targetFor(source ?? 'json', preferred) });
  }

  /**
   * What the text is. A JSON or a JSON Schema being typed, a brace missing, stays one of the
   * two: the keys of its root tell which.
   */
  private detected(text: string): DetectedSource {
    // A text with `$schema` that held no type: data that names its schema (tsconfig.json).
    if (text === this.notSchema) return { kind: 'source', language: 'json' };
    const current = this.state.source;
    if ((current === 'json' || current === 'json-schema') && looksLikeJson(text)) {
      const found = detectSource(text);
      return found.kind === 'source' &&
        (found.language === 'json' || found.language === 'json-schema')
        ? found
        : { kind: 'source', language: current };
    }
    return detectSource(text);
  }

  private convert(): void {
    clearTimeout(this.timer);
    this.detect();
    const { text, source, target, options, rootName, read, sourceRead, fieldNames } = this.state;
    this.ticket += 1;
    if (text.trim() === '' || source === undefined) {
      // E2, or a language Zap does not read: no output, the page says why.
      this.update({
        output: undefined,
        stale: false,
        issue: undefined,
        failure: undefined,
        pending: false,
      });
      return;
    }
    const ticket = this.ticket;
    const choice = { target, options: options[target] } as TargetChoice;
    this.update({ pending: true });
    // The example JSON writes the keys of the JSON: "Field names" is for the types.
    this.worker
      .request({
        type: 'convert',
        ...choice,
        text,
        rootName,
        read,
        source,
        sourceRead,
        fieldNames: target === 'json-example' ? 'json' : fieldNames,
      })
      .then(
        (result) => {
          if (!this.current(ticket)) return;
          this.update({
            output: {
              source,
              target,
              files: result.files,
              types: result.types,
              losses: result.losses,
              counts: result.counts,
              typeNames: result.typeNames,
            },
            stale: false,
            issue: undefined,
            failure: undefined,
            pending: false,
          });
        },
        (error: unknown) => {
          if (!this.current(ticket)) return;
          const failure: ConverterFailure =
            error instanceof CodegenWorkerError ? error.failure : { code: 'worker-failed' };
          if (failure.code === 'superseded') return;
          if (this.readAsJson(failure)) return;
          const stale = this.state.output !== undefined;
          if (failure.code === 'invalid-json') {
            this.update({ issue: failure.issue, failure: undefined, stale, pending: false });
          } else {
            this.update({ failure, issue: undefined, stale, pending: false });
          }
        },
      );
  }

  /**
   * A schema the detection found (not one chosen, nor given by a file) that gives no type is
   * a data file naming its schema (`tsconfig.json`, `biome.json`): converted as a JSON.
   */
  private readAsJson(failure: ConverterFailure): boolean {
    const { source, sourceChosen, sourceGiven, text } = this.state;
    if (failure.code !== 'no-declaration' || source !== 'json-schema') return false;
    if (sourceChosen || sourceGiven) return false;
    this.notSchema = text;
    this.convert();
    return true;
  }

  private current(ticket: number): boolean {
    return !this.disposed && ticket === this.ticket;
  }

  private update(change: Partial<ConverterState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
