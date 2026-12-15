import type { TextLanguage } from '../../engines/text-stats/Language';
import {
  READING_WPM,
  SPEAKING_WPM,
  checkLimit,
  type LimitStatus,
} from '../../engines/text-stats/Pace';
import { TextStats, type TextAnalysis } from '../../engines/text-stats/TextStats';
import type { Store } from '../../ui/store';
import { TextStatsWorkerError } from '../../workers/TextStatsWorkerClient';

/** What the page puts first: the alias the visitor came by. */
export const FOCUSES = ['overview', 'counts', 'limits', 'time', 'duplicates', 'phrases'] as const;
export type Focus = (typeof FOCUSES)[number];

/** The limits of the bar: a post, an SMS, or a number of one's own. */
export const LIMIT_PRESETS = { post: 280, sms: 160 } as const;
export type LimitChoice = keyof typeof LIMIT_PRESETS | 'custom';

/** A text up to this many UTF-16 units is read on the spot; a longer one goes to the worker. */
export const INLINE_LIMIT = 20_000;
/** Wait after the last keystroke before a long text is read. */
export const DEBOUNCE_MS = 250;
/** A file bigger than this is refused: it would not fit a text box, and a page. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const PACE_RANGE = { min: 50, max: 1000 } as const;
export const CUSTOM_LIMIT_MAX = 1_000_000;

/** What the session asks of the worker; the client in the page, a fake in tests. */
export interface TextAnalysisRemote {
  analyse(text: string, language: TextLanguage): Promise<TextAnalysis>;
}

export type TextFailure = 'timeout' | 'failed' | 'too-big' | 'not-text';

export interface TextAnalysisState {
  readonly focus: Focus;
  readonly language: TextLanguage;
  readonly text: string;
  readonly fileName: string | undefined;
  readonly analysis: TextAnalysis;
  /** A text is being read: `analysis` is still the one of the text before. */
  readonly busy: boolean;
  readonly failure: TextFailure | undefined;
  readonly ignoreStopWords: boolean;
  readonly readingWpm: number;
  readonly speakingWpm: number;
  readonly limitChoice: LimitChoice;
  readonly customLimit: number;
  readonly limit: LimitStatus;
}

/**
 * The text analysis tool: a text typed, pasted or read from a file, with its figures kept up to
 * date. A short text is read at each keystroke; a long one waits for a pause, then goes to a
 * Web Worker, where the latest text replaces the older. Nothing is stored.
 */
export class TextAnalysisSession implements Store<TextAnalysisState> {
  #state: TextAnalysisState;
  readonly #listeners = new Set<() => void>();
  readonly #stats = new TextStats();
  #work = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly remote: TextAnalysisRemote | undefined,
    focus: Focus,
    language: TextLanguage = 'en',
    private readonly debounceMs = DEBOUNCE_MS,
  ) {
    const analysis = this.#stats.analyse('', language);
    this.#state = {
      focus,
      language,
      text: '',
      fileName: undefined,
      analysis,
      busy: false,
      failure: undefined,
      ignoreStopWords: true,
      readingWpm: READING_WPM,
      speakingWpm: SPEAKING_WPM,
      limitChoice: 'post',
      customLimit: 100,
      limit: checkLimit(0, LIMIT_PRESETS.post),
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): TextAnalysisState {
    return this.#state;
  }

  setFocus(focus: Focus): void {
    this.#set({ focus });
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
    this.#set({ text: text.replace(/^\ufeff/u, ''), fileName: file.name, failure: undefined });
    this.#refresh();
  }

  /** The language of the page: the words are cut, and the common words known, by it. */
  setLanguage(language: TextLanguage): void {
    if (language === this.#state.language) return;
    this.#set({ language });
    this.#refresh();
  }

  setIgnoreStopWords(ignoreStopWords: boolean): void {
    this.#set({ ignoreStopWords });
  }

  /** A pace out of reason is brought back into the range; a non-number changes nothing. */
  setReadingWpm(value: number): void {
    if (Number.isFinite(value)) this.#set({ readingWpm: clampPace(value) });
  }

  setSpeakingWpm(value: number): void {
    if (Number.isFinite(value)) this.#set({ speakingWpm: clampPace(value) });
  }

  setLimitChoice(limitChoice: LimitChoice): void {
    this.#set({ limitChoice });
    this.#updateLimit();
  }

  setCustomLimit(value: number): void {
    if (!Number.isFinite(value)) return;
    this.#set({ customLimit: Math.min(Math.max(Math.round(value), 1), CUSTOM_LIMIT_MAX) });
    this.#updateLimit();
  }

  /** Stops answering: the page is leaving. */
  dispose(): void {
    this.#work++;
    clearTimeout(this.#timer);
  }

  /** Reads the text again: on the spot if it is short, after a pause and by the worker if not. */
  #refresh(): void {
    const work = ++this.#work;
    clearTimeout(this.#timer);
    const { text, language } = this.#state;
    if (this.remote === undefined || text.length <= INLINE_LIMIT) {
      this.#set({ analysis: this.#stats.analyse(text, language), busy: false });
      this.#updateLimit();
      return;
    }
    this.#set({ busy: true });
    this.#timer = setTimeout(() => {
      this.remote?.analyse(text, language).then(
        (analysis) => {
          if (work !== this.#work) return;
          this.#set({ analysis, busy: false });
          this.#updateLimit();
        },
        (error: unknown) => {
          if (work === this.#work) this.#fail(error);
        },
      );
    }, this.debounceMs);
  }

  #fail(error: unknown): void {
    // A newer request took the place of this one: its own answer is on the way.
    if (error instanceof TextStatsWorkerError && error.failure.code === 'superseded') return;
    const timeout = error instanceof TextStatsWorkerError && error.failure.code === 'timeout';
    this.#set({ busy: false, failure: timeout ? 'timeout' : 'failed' });
  }

  #updateLimit(): void {
    const { limitChoice, customLimit, analysis } = this.#state;
    const limit = limitChoice === 'custom' ? customLimit : LIMIT_PRESETS[limitChoice];
    this.#set({ limit: checkLimit(analysis.counts.characters, limit) });
  }

  #set(patch: Partial<TextAnalysisState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}

function clampPace(value: number): number {
  return Math.min(Math.max(Math.round(value), PACE_RANGE.min), PACE_RANGE.max);
}

/** A control character other than the usual spaces (tab, line breaks, form feed). */
function hasControlCharacter(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x20 && code !== 9 && code !== 10 && code !== 12 && code !== 13) return true;
  }
  return false;
}
