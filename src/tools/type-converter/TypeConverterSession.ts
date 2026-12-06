import type { GeneratedFile } from '../../engines/codegen/CodeEmitter';
import {
  defaultOptions,
  READ_DEFAULTS,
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
  readonly target: TargetLanguage;
  readonly files: readonly GeneratedFile[];
  readonly types: number;
}

export interface ConverterState {
  readonly text: string;
  readonly target: TargetLanguage;
  readonly options: AllOptions;
  readonly rootName: string;
  readonly read: ReadOptions;
  /** Missing while nothing was converted, or once the text is empty (E2). */
  readonly output?: ConverterOutput | undefined;
  /** The output no longer matches the text: it is the last valid version (E1). */
  readonly stale: boolean;
  /** The fault of an invalid JSON (E1). */
  readonly issue?: JsonIssue | undefined;
  /** Too large, too deep, too many classes, too long, no worker (E3 to E6, E10). */
  readonly failure?: ConverterFailure | undefined;
  /** A line about the file opened (E7, several files). */
  readonly notice?: ConverterFailure | undefined;
  readonly pending: boolean;
  /** The file shown, in "separate files". */
  readonly fileIndex: number;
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
};

/**
 * The state of the type converter: the JSON, the target and its options. It asks the worker
 * for a conversion after a pause in typing, or at once when a choice changes; the output
 * of the last valid text stays on screen while the text is broken.
 */
export class TypeConverterSession implements Store<ConverterState> {
  private state: ConverterState;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The latest request: an older answer is dropped. */
  private ticket = 0;
  private disposed = false;

  constructor(
    private readonly worker: CodegenRequester,
    start: ConverterStart,
  ) {
    this.state = {
      text: start.text,
      target: start.target,
      options: ALL_DEFAULTS,
      rootName: 'Root',
      read: READ_DEFAULTS,
      stale: false,
      pending: false,
      fileIndex: 0,
    };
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

  /** Typing: converted after a pause. */
  setText(text: string): void {
    this.update({ text, notice: undefined });
    this.convertLater();
  }

  /** A file opened, an example, a JSON from the workshop: converted at once. */
  replaceText(text: string): void {
    this.update({ text, notice: undefined });
    this.convert();
  }

  setTarget(target: TargetLanguage): void {
    if (target === this.state.target) return;
    this.update({ target, fileIndex: 0 });
    this.convert();
  }

  /** Options of one language; those of the others are kept for the session (A1). */
  changeOptions<L extends TargetLanguage>(target: L, change: Partial<TargetOptions[L]>): void {
    const options = {
      ...this.state.options,
      [target]: { ...this.state.options[target], ...change },
    };
    this.update({ options, fileIndex: 0 });
    if (target === this.state.target) this.convert();
  }

  setRootName(rootName: string): void {
    this.update({ rootName });
    this.convertLater();
  }

  changeRead(change: Partial<ReadOptions>): void {
    this.update({ read: { ...this.state.read, ...change } });
    this.convert();
  }

  selectFile(fileIndex: number): void {
    this.update({ fileIndex });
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

  private convert(): void {
    clearTimeout(this.timer);
    const { text, target, options, rootName, read } = this.state;
    if (text.trim() === '') {
      // E2: no output, nothing to say.
      this.ticket += 1;
      this.update({
        output: undefined,
        stale: false,
        issue: undefined,
        failure: undefined,
        pending: false,
      });
      return;
    }
    this.ticket += 1;
    const ticket = this.ticket;
    const choice = { target, options: options[target] } as TargetChoice;
    this.update({ pending: true });
    this.worker.request({ type: 'convert', ...choice, text, rootName, read }).then(
      (result) => {
        if (!this.current(ticket)) return;
        this.update({
          output: { target, files: result.files, types: result.types },
          stale: false,
          issue: undefined,
          failure: undefined,
          pending: false,
        });
        if (this.state.fileIndex >= result.files.length) this.update({ fileIndex: 0 });
      },
      (error: unknown) => {
        if (!this.current(ticket)) return;
        const failure: ConverterFailure =
          error instanceof CodegenWorkerError ? error.failure : { code: 'worker-failed' };
        if (failure.code === 'superseded') return;
        const stale = this.state.output !== undefined;
        if (failure.code === 'invalid-json') {
          this.update({ issue: failure.issue, failure: undefined, stale, pending: false });
        } else {
          this.update({ failure, issue: undefined, stale, pending: false });
        }
      },
    );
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
