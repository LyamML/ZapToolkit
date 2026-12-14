import {
  CASE_STYLES,
  CaseConverter,
  type CaseLanguage,
  type CaseStyle,
} from '../../engines/text-case/CaseConverter';
import type { Store } from '../../ui/store';

export { CASE_STYLES, type CaseLanguage, type CaseStyle };

/** What an address of the tool starts with: one case in the light, or none. */
export type CasePreset = CaseStyle | 'all';

export interface CaseConverterState {
  readonly text: string;
  readonly stripAccents: boolean;
  readonly lineByLine: boolean;
  /** The case an address asks for, shown first and marked; none on the main page. */
  readonly highlight: CaseStyle | undefined;
}

export type CaseResults = Readonly<Record<CaseStyle, string>>;

/**
 * The case converter: the text typed, the two options, and the case the address put in the
 * light. The text in each case is worked out from them, for the language of the page.
 */
export class CaseConverterSession implements Store<CaseConverterState> {
  #state: CaseConverterState;
  readonly #listeners = new Set<() => void>();
  #cache: { key: string; results: CaseResults } | undefined;

  constructor(preset: CasePreset) {
    this.#state = {
      text: '',
      stripAccents: false,
      lineByLine: false,
      highlight: preset === 'all' ? undefined : preset,
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): CaseConverterState {
    return this.#state;
  }

  setText(text: string): void {
    this.#set({ text });
  }

  setStripAccents(stripAccents: boolean): void {
    this.#set({ stripAccents });
  }

  setLineByLine(lineByLine: boolean): void {
    this.#set({ lineByLine });
  }

  /** Puts another case in the light (another address of the tool), or none. */
  setHighlight(preset: CasePreset): void {
    this.#set({ highlight: preset === 'all' ? undefined : preset });
  }

  clear(): void {
    this.#set({ text: '' });
  }

  /** The text in every case, in the language of the page, which decides the small words. */
  results(language: CaseLanguage): CaseResults {
    const { text, stripAccents, lineByLine } = this.#state;
    const key = JSON.stringify([text, stripAccents, lineByLine, language]);
    if (this.#cache?.key !== key) {
      const converter = new CaseConverter({ language, stripAccents, lineByLine });
      this.#cache = { key, results: converter.convertAll(text) };
    }
    return this.#cache.results;
  }

  #set(patch: Partial<CaseConverterState>): void {
    const next = { ...this.#state, ...patch };
    if (
      (Object.keys(patch) as (keyof CaseConverterState)[]).every((k) => next[k] === this.#state[k])
    ) {
      return;
    }
    this.#state = next;
    for (const listener of this.#listeners) listener();
  }
}
