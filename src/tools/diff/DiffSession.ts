import { DEFAULT_DIFF_OPTIONS, type DiffOptions } from '../../engines/diff/TextDiff';
import type { Store } from '../../ui/store';
import type { DiffFailure, DiffOutcome, DiffRequestBody } from '../../workers/diffProtocol';
import { DiffWorkerError } from '../../workers/DiffWorkerClient';
import { EXAMPLES } from './examples';

export const DIFF_MODES = ['text', 'json'] as const;
export type DiffMode = (typeof DIFF_MODES)[number];

export const DIFF_VIEWS = ['split', 'unified'] as const;
/** Side by side, or one column (always on a phone). */
export type DiffView = (typeof DIFF_VIEWS)[number];

/** The text before (`old`) or after (`new`) the changes. */
export type DiffSide = 'old' | 'new';

/** Pause in typing before the texts are compared again. */
export const TYPING_PAUSE_MS = 150;

/** The largest file opened on a side: 10 MB of text is far beyond a readable diff. */
export const MAX_FILE_BYTES = 10 * 1000 * 1000;

/** What the session asks the worker; `DiffWorkerClient` in the page, a fake in tests. */
export interface DiffRequester {
  request(body: DiffRequestBody): Promise<DiffOutcome>;
}

/** A file not opened, or a comparison that gave no result. */
export type DiffNotice =
  | Exclude<DiffFailure, { readonly code: 'superseded' }>
  | {
      readonly code: 'too-large' | 'not-text' | 'unreadable';
      readonly side: DiffSide;
      readonly name: string;
    };

export interface DiffState {
  readonly mode: DiffMode;
  readonly old: string;
  readonly new: string;
  /** The name of the file each side was opened from, for the patch. */
  readonly names: { readonly old?: string; readonly new?: string };
  readonly options: DiffOptions;
  readonly view: DiffView;
  /** Folds of unchanged lines opened. */
  readonly expanded: ReadonlySet<number>;
  /** Rows drawn: a diff of 10 000 lines comes in pieces. */
  readonly rowLimit: number;
  /** The last comparison; none while a side is empty. */
  readonly outcome: DiffOutcome | undefined;
  /** The texts changed since `outcome`: a newer one is coming. */
  readonly pending: boolean;
  readonly notice: DiffNotice | undefined;
}

const NONE: ReadonlySet<number> = new Set();

/**
 * The diff checker: two texts, compared in the worker a moment after each change, as
 * lines of text or as JSON documents. Nothing is kept: the texts live as long as the page.
 */
export class DiffSession implements Store<DiffState> {
  /** Rows drawn at first, and added by each "show more". */
  static readonly ROWS_SHOWN = 1000;

  #state: DiffState;
  readonly #listeners = new Set<() => void>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #requestId = 0;
  #disposed = false;

  constructor(
    private readonly worker: DiffRequester,
    mode: DiffMode,
  ) {
    this.#state = {
      mode,
      old: '',
      new: '',
      names: {},
      options: DEFAULT_DIFF_OPTIONS,
      view: 'split',
      expanded: NONE,
      rowLimit: DiffSession.ROWS_SHOWN,
      outcome: undefined,
      pending: false,
      notice: undefined,
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): DiffState {
    return this.#state;
  }

  setMode(mode: DiffMode): void {
    if (mode === this.#state.mode) return;
    this.#set({ mode });
    this.#compareNow();
  }

  setText(side: DiffSide, text: string): void {
    if (text === this.#state[side]) return;
    const names = text === '' ? withoutName(this.#state.names, side) : this.#state.names;
    this.#set({ [side]: text, names, notice: undefined });
    this.#schedule();
  }

  /** Reads a text file into a side; a file too large or not text is refused, with a notice. */
  async openFile(side: DiffSide, file: File): Promise<void> {
    const { name } = file;
    if (file.size > MAX_FILE_BYTES) {
      this.#set({ notice: { code: 'too-large', side, name } });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      this.#set({ notice: { code: 'unreadable', side, name } });
      return;
    }
    // A NUL character does not belong in a text: an image, an archive, a program…
    if (text.includes('\u0000')) {
      this.#set({ notice: { code: 'not-text', side, name } });
      return;
    }
    this.#set({ [side]: text, names: { ...this.#state.names, [side]: name }, notice: undefined });
    this.#compareNow();
  }

  swap(): void {
    const { old, new: next, names } = this.#state;
    this.#set({
      old: next,
      new: old,
      names: {
        ...(names.new === undefined ? {} : { old: names.new }),
        ...(names.old === undefined ? {} : { new: names.old }),
      },
    });
    this.#compareNow();
  }

  clear(): void {
    this.#set({ old: '', new: '', names: {}, notice: undefined });
    this.#compareNow();
  }

  loadExample(): void {
    const example = EXAMPLES[this.#state.mode];
    this.#set({ old: example.old, new: example.new, names: {}, notice: undefined });
    this.#compareNow();
  }

  setOptions(patch: Partial<DiffOptions>): void {
    this.#set({ options: { ...this.#state.options, ...patch } });
    this.#compareNow();
  }

  setView(view: DiffView): void {
    this.#set({ view });
  }

  /** Opens a fold of unchanged lines. */
  expand(id: number): void {
    this.#set({ expanded: new Set([...this.#state.expanded, id]) });
  }

  /** Draws more rows of a long diff. */
  showMore(): void {
    this.#set({ rowLimit: this.#state.rowLimit + DiffSession.ROWS_SHOWN });
  }

  /** Stops any work: the page is leaving. */
  dispose(): void {
    this.#disposed = true;
    clearTimeout(this.#timer);
    this.#requestId++;
  }

  #schedule(): void {
    clearTimeout(this.#timer);
    if (!this.#ready()) {
      this.#compareNow();
      return;
    }
    this.#set({ pending: true });
    this.#timer = setTimeout(() => {
      this.#compareNow();
    }, TYPING_PAUSE_MS);
  }

  /** Both sides hold something: an empty side is a text still to come. */
  #ready(): boolean {
    return this.#state.old.trim() !== '' && this.#state.new.trim() !== '';
  }

  #compareNow(): void {
    clearTimeout(this.#timer);
    if (this.#disposed) return;
    const id = ++this.#requestId;
    if (!this.#ready()) {
      this.#set({ outcome: undefined, pending: false });
      return;
    }
    this.#set({ pending: true });
    const { mode, old, new: next, options } = this.#state;
    const body: DiffRequestBody =
      mode === 'json'
        ? { type: 'compare', mode, old, new: next }
        : { type: 'compare', mode, old, new: next, options };
    this.worker.request(body).then(
      (outcome) => {
        if (id !== this.#requestId) return;
        this.#set({
          outcome,
          pending: false,
          notice: undefined,
          expanded: NONE,
          rowLimit: DiffSession.ROWS_SHOWN,
        });
      },
      (error: unknown) => {
        if (id !== this.#requestId) return;
        const failure: DiffFailure =
          error instanceof DiffWorkerError ? error.failure : { code: 'worker-failed' };
        if (failure.code === 'superseded') return;
        this.#set({ pending: false, notice: failure });
      },
    );
  }

  #set(patch: Partial<DiffState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}

function withoutName(names: DiffState['names'], side: DiffSide): DiffState['names'] {
  const other = side === 'old' ? 'new' : 'old';
  const kept = names[other];
  return kept === undefined ? {} : { [other]: kept };
}
