import type { CleanAction, CleanResult } from '../../engines/unicode/TextCleaner';
import { TextCleaner } from '../../engines/unicode/TextCleaner';
import {
  TextInspection,
  TextInspector,
  type TextAnalysis,
} from '../../engines/unicode/TextInspector';
import type { Store } from '../../ui/store';
import { CharactersWorkerError } from '../../workers/CharactersWorkerClient';

export const CHARACTER_MODES = ['whitespace', 'characters'] as const;
export type CharacterMode = (typeof CHARACTER_MODES)[number];

/** A text up to this many UTF-16 units is read on the spot; a longer one goes to the worker. */
export const INLINE_LIMIT = 20_000;
/** Characters shown at once in the table. */
export const TABLE_PAGE = 100;
/** UTF-16 units of the text shown at once in the visible text. */
export const VISIBLE_PAGE = 5_000;

/** What the session asks of the worker; `CharactersWorkerClient` in the page, a fake in tests. */
export interface CharactersRemote {
  inspect(text: string): Promise<TextAnalysis>;
  clean(text: string, action: CleanAction): Promise<CleanResult>;
}

/** What the last cleaning did, for the line under the buttons. */
export interface CleanReport {
  readonly action: CleanAction;
  readonly changed: boolean;
  readonly count: number | undefined;
}

export interface CharactersState {
  readonly mode: CharacterMode;
  readonly text: string;
  /** What the figures and the table are about: the selected part, or the whole text. */
  readonly subject: 'all' | 'selection';
  readonly inspection: TextInspection;
  /** A big text is being read: `inspection` is still the one of the text before. */
  readonly busy: boolean;
  readonly failure: 'timeout' | 'failed' | undefined;
  readonly tablePage: number;
  readonly visiblePage: number;
  readonly cleaned: CleanReport | undefined;
  readonly canUndo: boolean;
}

/**
 * The character inspector: a text, a part of it selected or not, looked at in one pass, and
 * cleaned by one action at a time, which one undo takes back. A short text is read at each
 * keystroke; a long one goes to a Web Worker, where the latest text replaces the older.
 */
export class CharactersSession implements Store<CharactersState> {
  #state: CharactersState;
  readonly #listeners = new Set<() => void>();
  readonly #inspector = new TextInspector();
  readonly #cleaner = new TextCleaner();
  #selection = { start: 0, end: 0 };
  #previousText: string | undefined;
  #work = 0;

  constructor(
    private readonly remote: CharactersRemote | undefined,
    mode: CharacterMode,
  ) {
    this.#state = {
      mode,
      text: '',
      subject: 'all',
      inspection: this.#inspector.inspect(''),
      busy: false,
      failure: undefined,
      tablePage: 0,
      visiblePage: 0,
      cleaned: undefined,
      canUndo: false,
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): CharactersState {
    return this.#state;
  }

  setMode(mode: CharacterMode): void {
    this.#set({ mode });
  }

  setText(text: string): void {
    if (text === this.#state.text) return;
    this.#previousText = undefined;
    this.#selection = { start: 0, end: 0 };
    this.#set({ text, cleaned: undefined, canUndo: false, failure: undefined });
    this.#refresh();
  }

  /** The selected part of the text, as the textarea reports it; an empty one is no selection. */
  setSelection(start: number, end: number): void {
    const length = this.#state.text.length;
    const from = clamp(Math.min(start, end), length);
    const to = clamp(Math.max(start, end), length);
    // A caret is no selection: one way to say so, so that moving it changes nothing.
    const next = from === to ? { start: 0, end: 0 } : { start: from, end: to };
    if (next.start === this.#selection.start && next.end === this.#selection.end) return;
    this.#selection = next;
    this.#refresh();
  }

  setTablePage(page: number): void {
    const pages = Math.ceil(this.#state.inspection.lengths.graphemes / TABLE_PAGE);
    this.#set({ tablePage: clamp(page, Math.max(0, pages - 1)) });
  }

  setVisiblePage(page: number): void {
    const pages = Math.ceil(this.#state.inspection.lengths.utf16Units / VISIBLE_PAGE);
    this.#set({ visiblePage: clamp(page, Math.max(0, pages - 1)) });
  }

  /** Cleans the whole text, whatever is selected. */
  async clean(action: CleanAction): Promise<void> {
    const { text } = this.#state;
    if (text === '') return;
    const work = ++this.#work;
    let result: CleanResult;
    try {
      result =
        this.remote === undefined || text.length <= INLINE_LIMIT
          ? this.#cleaner.apply(text, action)
          : await this.remote.clean(text, action);
    } catch (error) {
      if (work === this.#work) this.#fail(error);
      return;
    }
    if (work !== this.#work || text !== this.#state.text) return;
    const cleaned: CleanReport = {
      action,
      changed: result.changed,
      count: result.count,
    };
    if (!result.changed) {
      this.#set({ cleaned, failure: undefined });
      return;
    }
    this.#previousText = text;
    this.#selection = { start: 0, end: 0 };
    this.#set({ text: result.text, cleaned, canUndo: true, failure: undefined });
    this.#refresh();
  }

  /** Takes back the last cleaning. */
  undo(): void {
    if (this.#previousText === undefined) return;
    const text = this.#previousText;
    this.#previousText = undefined;
    this.#selection = { start: 0, end: 0 };
    this.#set({ text, cleaned: undefined, canUndo: false, failure: undefined });
    this.#refresh();
  }

  clear(): void {
    this.setText('');
  }

  /** Stops answering: the page is leaving. */
  dispose(): void {
    this.#work++;
  }

  #subject(): { text: string; subject: 'all' | 'selection' } {
    const { start, end } = this.#selection;
    return start === end
      ? { text: this.#state.text, subject: 'all' }
      : { text: this.#state.text.slice(start, end), subject: 'selection' };
  }

  /** Looks at the subject again: on the spot if it is short, through the worker if not. */
  #refresh(): void {
    const work = ++this.#work;
    const { text, subject } = this.#subject();
    if (this.remote === undefined || text.length <= INLINE_LIMIT) {
      this.#set({
        subject,
        inspection: this.#inspector.inspect(text),
        busy: false,
        tablePage: 0,
        visiblePage: 0,
      });
      return;
    }
    this.#set({ subject, busy: true });
    this.remote.inspect(text).then(
      (analysis) => {
        if (work !== this.#work) return;
        this.#set({
          inspection: new TextInspection(text, analysis),
          busy: false,
          tablePage: 0,
          visiblePage: 0,
        });
      },
      (error: unknown) => {
        if (work === this.#work) this.#fail(error);
      },
    );
  }

  #fail(error: unknown): void {
    // A newer request took the place of this one: its own answer is on the way.
    if (error instanceof CharactersWorkerError && error.failure.code === 'superseded') return;
    const timeout = error instanceof CharactersWorkerError && error.failure.code === 'timeout';
    this.#set({ busy: false, failure: timeout ? 'timeout' : 'failed' });
  }

  #set(patch: Partial<CharactersState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), max);
}
