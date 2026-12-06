import type { TypeScriptOptions } from '../../engines/codegen/TypeScriptEmitter';
import type { FlatSeparator } from '../../engines/json/JsonFlattener';
import type { DuplicateKey, JsonIssue } from '../../engines/json/JsonParser';
import type { PathStep } from '../../engines/json/JsonPaths';
import type { JsonIndent } from '../../engines/json/JsonPrinter';
import type { RepairChange } from '../../engines/json/JsonRepair';
import type { Store } from '../../ui/store';
import type {
  JsonRequestBody,
  JsonRequestType,
  JsonResults,
  JsonTransform,
  SampleRequestOptions,
} from '../../workers/jsonProtocol';
import { JsonWorkerError } from '../../workers/JsonWorkerClient';
import type { PageFailure } from './messages';
import type { SchemaMode, TabId } from './presets';
import { TextHistory } from './TextHistory';

/** Pause in typing before the text is checked again (spec 2.1, point 3). */
export const TYPING_PAUSE_MS = 250;

/** What the session asks the worker; `JsonWorkerClient` in the page, a fake in tests. */
export interface JsonRequester {
  request<T extends JsonRequestType>(
    body: JsonRequestBody & { readonly type: T },
  ): Promise<JsonResults[T]>;
}

export interface WorkshopSettings {
  readonly indent: JsonIndent;
  readonly sortKeys: boolean;
  readonly separator: FlatSeparator;
  readonly wrap: boolean;
  readonly treeSortKeys: boolean;
  readonly queryOutput: 'values' | 'paths';
  readonly rootName: string;
  readonly typescript: TypeScriptOptions;
  readonly schemaMode: SchemaMode;
  readonly sampleProperties: 'required' | 'all';
  readonly sampleItems: number;
}

export const DEFAULT_SETTINGS: WorkshopSettings = {
  indent: 2,
  sortKeys: false,
  separator: '.',
  wrap: true,
  treeSortKeys: false,
  queryOutput: 'values',
  rootName: 'Root',
  typescript: { declaration: 'interface', readonly: false, exported: true },
  schemaMode: 'create',
  sampleProperties: 'required',
  sampleItems: 1,
};

/** The state of the document in the editor, after its last analysis. */
export interface DocumentState {
  readonly status: 'pending' | 'empty' | 'valid' | 'invalid' | 'failed';
  readonly bytes?: number;
  readonly issue?: JsonIssue;
  readonly duplicates: readonly DuplicateKey[];
  readonly repairable: boolean;
  /** Lines of the text at its last analysis, for the editor's margin. */
  readonly lineCount?: number;
  /** Too large, too deep, too long, or the worker failed. */
  readonly failure?: PageFailure;
}

/** A result shown by a tab, or why there is none. */
export interface Derived<T> {
  readonly result?: T;
  readonly failure?: PageFailure;
}

export interface WorkshopState {
  readonly text: string;
  /** The name of the file opened, for the name of the saved file. */
  readonly fileName: string | undefined;
  readonly tab: TabId;
  readonly doc: DocumentState;
  /** The last valid document: the other tabs show it while the text is broken (E1). */
  readonly valid: { readonly text: string } | undefined;
  /** Grows each time `valid` changes: the tree starts again from it. */
  readonly validVersion: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** What "Repair" changed, until the next edit (E2). */
  readonly repaired: readonly RepairChange[] | undefined;
  /** Why the last rewrite or file did not go through. */
  readonly notice: PageFailure | undefined;
  readonly settings: WorkshopSettings;
  readonly tree: Derived<JsonResults['tree']>;
  readonly table: Derived<JsonResults['table']>;
  /** The array chosen with "View as a table" (A12); none: the first one found. */
  readonly tableLocation: readonly PathStep[] | undefined;
  readonly query: Derived<JsonResults['query']> & { readonly expression: string };
  readonly typescript: Derived<JsonResults['typescript']>;
  readonly schemaOut: Derived<JsonResults['schema']>;
  /** The schema of the "check" and "example" ways of the Schema tab. */
  readonly schemaText: string;
  readonly validation: Derived<JsonResults['validate']>;
  readonly sample: Derived<JsonResults['sample']>;
}

export interface SessionStart {
  readonly text: string;
  readonly tab: TabId;
  readonly schemaText: string;
  readonly words: SampleRequestOptions['words'];
  readonly settings?: Partial<WorkshopSettings>;
}

/** Rewrites still allowed while the text is not valid JSON (mockup, invalid JSON). */
const ALWAYS_ALLOWED: ReadonlySet<JsonTransform> = new Set(['unescape', 'repair']);

type DerivedKind =
  'tree' | 'table' | 'query' | 'typescript' | 'schemaOut' | 'validation' | 'sample';

/**
 * The JSON workshop's state: the text and its undo history, its analysis, and the result
 * of each tab. Every computation goes to the worker; only the tab on screen is computed,
 * once per change of what it depends on.
 */
export class JsonWorkshopSession implements Store<WorkshopState> {
  private state: WorkshopState;
  private readonly listeners = new Set<() => void>();
  private readonly history: TextHistory;
  private typingTimer: ReturnType<typeof setTimeout> | undefined;
  private queryTimer: ReturnType<typeof setTimeout> | undefined;
  private schemaTimer: ReturnType<typeof setTimeout> | undefined;
  private schemaVersion = 0;
  private words: SampleRequestOptions['words'];
  /** What each tab's result was computed from, to skip computing it again. */
  private readonly computed = new Map<DerivedKind, string>();
  private disposed = false;
  /** The analysis on its way, awaited by a rewrite (U9). */
  private analyzing: Promise<void> = Promise.resolve();

  constructor(
    private readonly worker: JsonRequester,
    start: SessionStart,
  ) {
    this.history = new TextHistory(start.text);
    this.words = start.words;
    this.state = {
      text: start.text,
      fileName: undefined,
      tab: start.tab,
      doc: { status: 'pending', duplicates: [], repairable: false },
      valid: undefined,
      validVersion: 0,
      canUndo: false,
      canRedo: false,
      repaired: undefined,
      notice: undefined,
      settings: { ...DEFAULT_SETTINGS, ...start.settings },
      tree: {},
      table: {},
      tableLocation: undefined,
      query: { expression: '$' },
      typescript: {},
      schemaOut: {},
      schemaText: start.schemaText,
      validation: {},
      sample: {},
    };
    this.analyze();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): WorkshopState {
    return this.state;
  }

  /** Typing: checked after a pause, and one undo step per pause. */
  setText(text: string): void {
    if (text === this.state.text) {
      return;
    }
    this.update({ text, repaired: undefined, notice: undefined });
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => {
      this.typingTimer = undefined;
      this.commit();
    }, TYPING_PAUSE_MS);
  }

  /** A whole new text (a file, the example, "Open in the Text tab"): one undo step. */
  replaceText(text: string, fileName?: string): void {
    this.flush();
    this.history.push(text);
    this.update({
      text,
      ...(fileName === undefined ? {} : { fileName }),
      repaired: undefined,
      notice: undefined,
      ...this.undoState(),
    });
    this.analyze();
  }

  /** Something the page found wrong before the text came in (a file too large, not text). */
  showNotice(notice: PageFailure | undefined): void {
    this.update({ notice });
  }

  /** Format, Minify, Flatten…: one undo step each (A5). */
  async rewrite(transform: JsonTransform): Promise<void> {
    this.flush();
    // Typing just committed: its analysis says whether the text is valid now.
    await this.analyzing;
    if (this.disposed) {
      return;
    }
    const { doc, text, settings } = this.state;
    if (doc.status !== 'valid' && !ALWAYS_ALLOWED.has(transform)) {
      return;
    }
    try {
      const result = await this.worker.request({
        type: 'transform',
        text,
        transform,
        options: {
          indent: settings.indent,
          sortKeys: settings.sortKeys,
          separator: settings.separator,
        },
      });
      if (this.isStale(text)) {
        return;
      }
      this.history.push(result.text);
      this.update({
        text: result.text,
        repaired: result.changes,
        notice: undefined,
        ...this.undoState(),
      });
      this.analyze();
    } catch (error) {
      this.fail(error, (failure) => {
        this.update({ notice: failure });
      });
    }
  }

  undo(): void {
    this.flush();
    if (this.history.canUndo) {
      this.moveTo(this.history.undo());
    }
  }

  redo(): void {
    this.flush();
    if (this.history.canRedo) {
      this.moveTo(this.history.redo());
    }
  }

  dismissRepair(): void {
    this.update({ repaired: undefined });
  }

  /** Opens the Table tab on an array chosen in the tree; `undefined`: the first one (A12). */
  showTable(location: readonly PathStep[] | undefined): void {
    this.flush();
    this.update({ tab: 'table', tableLocation: location });
    this.refresh();
  }

  setTab(tab: TabId): void {
    this.flush();
    this.update({ tab });
    this.refresh();
  }

  changeSettings(change: Partial<WorkshopSettings>): void {
    this.update({ settings: { ...this.state.settings, ...change } });
    this.refresh();
  }

  setQuery(expression: string): void {
    this.update({ query: { ...this.state.query, expression } });
    clearTimeout(this.queryTimer);
    this.queryTimer = setTimeout(() => {
      this.refresh();
    }, TYPING_PAUSE_MS);
  }

  setSchemaText(schemaText: string): void {
    this.schemaVersion += 1;
    this.update({ schemaText });
    clearTimeout(this.schemaTimer);
    this.schemaTimer = setTimeout(() => {
      this.refresh();
    }, TYPING_PAUSE_MS);
  }

  /** The neutral words of the example, in the page's language (D-053 § 7). */
  setWords(words: SampleRequestOptions['words']): void {
    this.words = words;
    this.refresh();
  }

  /** Called when the page closes: nothing more is computed. */
  dispose(): void {
    this.disposed = true;
    clearTimeout(this.typingTimer);
    clearTimeout(this.queryTimer);
    clearTimeout(this.schemaTimer);
  }

  /** Commits typing still waiting for its pause. */
  private flush(): void {
    if (this.typingTimer !== undefined) {
      clearTimeout(this.typingTimer);
      this.typingTimer = undefined;
      this.commit();
    }
  }

  private commit(): void {
    this.history.push(this.state.text);
    // The fault shown was found in an older text: it goes until the new analysis. The line
    // count stays, so that the margin does not jump.
    const { lineCount } = this.state.doc;
    this.update({
      ...this.undoState(),
      doc: {
        status: 'pending',
        duplicates: [],
        repairable: false,
        ...(lineCount === undefined ? {} : { lineCount }),
      },
    });
    this.analyze();
  }

  private moveTo(text: string): void {
    this.update({ text, repaired: undefined, notice: undefined, ...this.undoState() });
    this.analyze();
  }

  private undoState(): Pick<WorkshopState, 'canUndo' | 'canRedo'> {
    return { canUndo: this.history.canUndo, canRedo: this.history.canRedo };
  }

  private analyze(): void {
    this.analyzing = this.runAnalysis();
  }

  private async runAnalysis(): Promise<void> {
    if (this.disposed) {
      return;
    }
    const text = this.state.text;
    try {
      const { analysis, repairable, lineCount } = await this.worker.request({
        type: 'analyze',
        text,
      });
      if (this.isStale(text)) {
        return;
      }
      switch (analysis.status) {
        case 'empty':
          this.update({ doc: { status: 'empty', duplicates: [], repairable: false, lineCount } });
          break;
        case 'invalid':
          this.update({
            doc: {
              status: 'invalid',
              bytes: analysis.bytes,
              issue: analysis.issue,
              duplicates: [],
              repairable,
              lineCount,
            },
          });
          break;
        case 'valid':
          this.update({
            doc: {
              status: 'valid',
              bytes: analysis.bytes,
              duplicates: analysis.duplicates,
              repairable: false,
              lineCount,
            },
            valid: { text },
            validVersion: this.state.validVersion + 1,
            // Results of the older document go: a tab never shows them for this one (U8).
            tree: {},
            table: {},
            query: { expression: this.state.query.expression },
            typescript: {},
            schemaOut: {},
            validation: {},
          });
          this.refresh();
          break;
      }
    } catch (error) {
      this.fail(error, (failure) => {
        if (this.state.text === text) {
          this.update({ doc: { status: 'failed', duplicates: [], repairable: false, failure } });
        }
      });
    }
  }

  /** Computes the result of the tab on screen, if what it depends on changed. */
  private refresh(): void {
    const { tab, settings, valid } = this.state;
    if (tab === 'tree' && valid !== undefined) {
      this.run('tree', [], () => this.worker.request({ type: 'tree', text: valid.text }));
    } else if (tab === 'table' && valid !== undefined) {
      this.refreshTable(valid.text);
    } else if (tab === 'query' && valid !== undefined) {
      const { expression } = this.state.query;
      this.run('query', [settings.queryOutput, expression], () =>
        this.worker.request({
          type: 'query',
          text: valid.text,
          expression,
          output: settings.queryOutput,
        }),
      );
    } else if (tab === 'typescript' && valid !== undefined) {
      this.run('typescript', [settings.rootName, JSON.stringify(settings.typescript)], () =>
        this.worker.request({
          type: 'typescript',
          text: valid.text,
          rootName: settings.rootName,
          options: settings.typescript,
        }),
      );
    } else if (tab === 'schema') {
      this.refreshSchema();
    }
  }

  private refreshTable(text: string): void {
    const location = this.state.tableLocation;
    this.run('table', [location === undefined ? '' : JSON.stringify(location)], () =>
      this.worker
        .request({ type: 'table', text, ...(location === undefined ? {} : { location }) })
        .then((result) => {
          // The array chosen is gone from the document: back to the first one, quietly.
          if (result.first && this.state.tableLocation === location) {
            this.update({ tableLocation: undefined });
          }
          return result;
        }),
    );
  }

  private refreshSchema(): void {
    const { settings, valid, schemaText } = this.state;
    const schemaKey = String(this.schemaVersion);
    if (settings.schemaMode === 'create' && valid !== undefined) {
      this.run('schemaOut', [], () => this.worker.request({ type: 'schema', text: valid.text }));
    } else if (settings.schemaMode === 'validate' && valid !== undefined) {
      this.run('validation', [schemaKey], () =>
        this.worker.request({ type: 'validate', text: valid.text, schema: schemaText }),
      );
    } else if (settings.schemaMode === 'example') {
      const options: SampleRequestOptions = {
        properties: settings.sampleProperties,
        arrayItems: settings.sampleItems,
        words: this.words,
      };
      this.run(
        'sample',
        [schemaKey, JSON.stringify(options)],
        () => this.worker.request({ type: 'sample', schema: schemaText, options }),
        false,
      );
    }
  }

  /**
   * Asks the worker for a tab's result, unless it was already computed from the same
   * inputs. `onDocument`: the result depends on the document, not only on the schema.
   */
  private run<K extends DerivedKind>(
    kind: K,
    inputs: readonly string[],
    ask: () => Promise<NonNullable<WorkshopState[K]['result']>>,
    onDocument = true,
  ): void {
    const key = [onDocument ? String(this.state.validVersion) : '', ...inputs].join('\u0000');
    if (this.computed.get(kind) === key) {
      return;
    }
    this.computed.set(kind, key);
    ask().then(
      (result) => {
        if (!this.disposed && this.computed.get(kind) === key) {
          this.setDerived(kind, { result });
        }
      },
      (error: unknown) => {
        this.fail(error, (failure) => {
          if (this.computed.get(kind) === key) {
            // Computed again next time: a time limit may pass on a second try.
            this.computed.delete(kind);
            this.setDerived(kind, { failure });
          }
        });
      },
    );
  }

  /** Closed, or the text changed while the worker was busy: its answer is dropped. */
  private isStale(text: string): boolean {
    return this.disposed || this.state.text !== text;
  }

  private setDerived(kind: DerivedKind, value: Derived<unknown>): void {
    if (kind === 'query') {
      this.update({
        query: { ...value, expression: this.state.query.expression },
      } as Partial<WorkshopState>);
    } else {
      this.update({ [kind]: value });
    }
  }

  /** Turns a worker error into a failure; a request replaced by a newer one is dropped. */
  private fail(error: unknown, show: (failure: PageFailure) => void): void {
    if (this.disposed) {
      return;
    }
    const failure: PageFailure =
      error instanceof JsonWorkerError ? error.failure : { code: 'worker-failed' };
    if (failure.code !== 'superseded') {
      show(failure);
    }
  }

  private update(change: Partial<WorkshopState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
