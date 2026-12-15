import type { CleanOptions } from '../../engines/text-clean/CleanOptions';
import { presetOptions, type PresetId } from '../../engines/text-clean/presets';
import { TextCleaning } from '../../engines/text-clean/TextCleaning';
import type { Store } from '../../ui/store';
import type { CleanReport } from '../../workers/textCleanProtocol';
import { cleanReport } from '../../workers/TextCleanWorkerHost';
import { TextCleanWorkerError } from '../../workers/TextCleanWorkerClient';

/** A text up to this many UTF-16 units is cleaned on the spot; a longer one goes to the worker. */
export const INLINE_LIMIT = 20_000;
/** Wait after the last keystroke or click before a long text is cleaned. */
export const DEBOUNCE_MS = 250;
/** A file bigger than this is refused: it would not fit a text box, and a page. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** What the session asks of the worker; the client in the page, a fake in tests. */
export interface TextCleanRemote {
  clean(text: string, options: CleanOptions): Promise<CleanReport>;
}

export type CleanerFailure = 'timeout' | 'failed' | 'too-big' | 'not-text';

export interface CleanerState {
  readonly options: CleanOptions;
  readonly text: string;
  readonly fileName: string | undefined;
  /** The cleaning of `text`: while a long text is being cleaned, the one of the text before. */
  readonly report: CleanReport;
  readonly busy: boolean;
  readonly failure: CleanerFailure | undefined;
}

/**
 * The text cleaner: a text typed, pasted or read from a file, cleaned with the options chosen
 * and kept up to date. A short text is cleaned at each change; a long one waits for a pause,
 * then goes to a Web Worker, where the latest request replaces the older. The text is never
 * changed: only the result is, and nothing is stored.
 */
export class CleanerSession implements Store<CleanerState> {
  #state: CleanerState;
  readonly #listeners = new Set<() => void>();
  readonly #cleaning = new TextCleaning();
  #work = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly remote: TextCleanRemote | undefined,
    preset: PresetId,
    locale: string,
    private readonly debounceMs = DEBOUNCE_MS,
  ) {
    // French typography keeps its no-break spaces on a French page; English has none.
    const options = { ...presetOptions(preset), locale, keepFrenchSpaces: locale === 'fr' };
    this.#state = {
      options,
      text: '',
      fileName: undefined,
      report: cleanReport(this.#cleaning, '', options),
      busy: false,
      failure: undefined,
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): CleanerState {
    return this.#state;
  }

  setText(text: string): void {
    if (text === this.#state.text && this.#state.fileName === undefined) return;
    this.#set({ text, fileName: undefined, failure: undefined });
    this.#refresh();
  }

  clear(): void {
    this.setText('');
  }

  /** Reads a text file the visitor chose or dropped; the file never leaves the page. */
  async loadFile(file: File): Promise<void> {
    if (file.size > MAX_FILE_BYTES) {
      this.#set({ failure: 'too-big' });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      this.#set({ failure: 'failed' });
      return;
    }
    // A control character other than the usual spaces: not a text file.
    if (hasControlCharacter(text.slice(0, 4096))) {
      this.#set({ failure: 'not-text' });
      return;
    }
    this.#set({ text: text.replace(/^\u{feff}/u, ''), fileName: file.name, failure: undefined });
    this.#refresh();
  }

  /** Changes some of the options; what is not named stays. */
  setOptions(patch: Partial<CleanOptions>): void {
    this.#set({ options: { ...this.#state.options, ...patch } });
    this.#refresh();
  }

  /** Starts again from the options of a preset. */
  applyPreset(preset: PresetId): void {
    const { locale, keepFrenchSpaces } = this.#state.options;
    this.#set({ options: { ...presetOptions(preset), locale, keepFrenchSpaces } });
    this.#refresh();
  }

  /** The language of the page: it decides how the lines are sorted. */
  setLocale(locale: string): void {
    if (locale === this.#state.options.locale) return;
    this.setOptions({ locale });
  }

  /** Draws the order of the lines again (the shuffle gives another one each time). */
  shuffleAgain(): void {
    this.#refresh();
  }

  /** Stops answering: the page is leaving. */
  dispose(): void {
    this.#work++;
    clearTimeout(this.#timer);
  }

  /** Cleans the text again: on the spot if it is short, after a pause and by the worker if not. */
  #refresh(): void {
    const work = ++this.#work;
    clearTimeout(this.#timer);
    const { text, options } = this.#state;
    if (this.remote === undefined || text.length <= INLINE_LIMIT) {
      this.#set({ report: cleanReport(this.#cleaning, text, options), busy: false });
      return;
    }
    this.#set({ busy: true });
    this.#timer = setTimeout(() => {
      this.remote?.clean(text, options).then(
        (report) => {
          if (work === this.#work) this.#set({ report, busy: false });
        },
        (error: unknown) => {
          if (work === this.#work) this.#fail(error);
        },
      );
    }, this.debounceMs);
  }

  #fail(error: unknown): void {
    // A newer request took the place of this one: its own answer is on the way.
    if (error instanceof TextCleanWorkerError && error.failure.code === 'superseded') return;
    const timeout = error instanceof TextCleanWorkerError && error.failure.code === 'timeout';
    this.#set({ busy: false, failure: timeout ? 'timeout' : 'failed' });
  }

  #set(patch: Partial<CleanerState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}

/** A control character other than the usual spaces (tab, line breaks, form feed). */
function hasControlCharacter(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x20 && code !== 9 && code !== 10 && code !== 12 && code !== 13) return true;
  }
  return false;
}
