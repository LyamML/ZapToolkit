import {
  compileRegex,
  toggleFlag,
  type RegexFlag,
  type RegexProblem,
} from '../../engines/regex/RegexCompiler';
import { escapeRegex } from '../../engines/regex/RegexEscape';
import { explainRegex, type ExplainToken } from '../../engines/regex/RegexExplainer';
import { captureGroupsOf, type CaptureGroup } from '../../engines/regex/RegexGroups';
import { REGEX_LIBRARY, type LibraryId } from '../../engines/regex/RegexLibrary';
import type { RegexRun, RunResult } from '../../engines/regex/RegexRunner';
import type { Store } from '../../ui/store';
import type { RegexFailure, RegexRunBody } from '../../workers/regexProtocol';
import { RegexWorkerError } from '../../workers/RegexWorkerClient';

/** Pause in typing before the pattern runs again on the text. */
export const TYPING_PAUSE_MS = 120;

export const RESULT_VIEWS = ['matches', 'replace', 'split', 'list'] as const;
export type ResultView = (typeof RESULT_VIEWS)[number];

/** A panel above the results: the library of patterns, or the escaping of a text. */
export type RegexPanel = 'library' | 'escape';

export interface RegexStart {
  readonly view: ResultView;
  readonly panel: RegexPanel | undefined;
}

/** What the session asks the worker; `RegexWorkerClient` in the page, a fake in tests. */
export interface RegexRunner {
  run(body: RegexRunBody): Promise<RunResult>;
}

/** A run that gave no result, shown in place of the results. */
export type RunFailure = Exclude<RegexFailure, { readonly code: 'superseded' }>;

export interface RegexState {
  readonly source: string;
  readonly flags: string;
  readonly text: string;
  readonly replacement: string;
  readonly view: ResultView;
  readonly panel: RegexPanel | undefined;
  /** The text typed in the escape panel, and the pattern it gives. */
  readonly escapeText: string;
  readonly escaped: string;
  /** What is wrong with the pattern; nothing runs while there is one. */
  readonly problem: RegexProblem | undefined;
  /** The pieces of the pattern, for its explanation; none when it is empty or invalid. */
  readonly tokens: readonly ExplainToken[];
  readonly groups: readonly CaptureGroup[];
  /** The pattern as a literal to paste in code, `/…/flags`; none when it is invalid. */
  readonly literal: string | undefined;
  /** What the list takes of each match: 0 for the whole match, or a group's number. */
  readonly listGroup: number;
  readonly listUnique: boolean;
  /** The last run of the pattern; kept on screen while a newer one is on its way. */
  readonly result: RegexRun | undefined;
  readonly pending: boolean;
  readonly failure: RunFailure | undefined;
}

/** The page opens on a pattern that shows every part of the tool at work. */
export const EXAMPLE = {
  source: String.raw`(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})`,
  flags: 'g',
  text: 'Releases: 2024-05-17, 2025-01-09 and 2025-12-31.',
  replacement: '$<day>/$<month>/$<year>',
} as const;

type PatternFacts = Pick<RegexState, 'problem' | 'tokens' | 'groups' | 'literal'>;

/** What the pattern says by itself, before it runs on any text. */
function readPattern(source: string, flags: string): PatternFacts {
  if (source === '') return { problem: undefined, tokens: [], groups: [], literal: undefined };
  const compiled = compileRegex(source, flags);
  if (!compiled.ok) {
    return { problem: compiled.problem, tokens: [], groups: [], literal: undefined };
  }
  return {
    problem: undefined,
    tokens: explainRegex(source, flags),
    groups: captureGroupsOf(source, flags),
    literal: String(compiled.regex),
  };
}

/**
 * The lines of the list: each match, or the text of one of its groups (0 for the whole
 * match); a group the match did not go through gives no line.
 */
export function listItems(run: RegexRun, group: number, unique: boolean): readonly string[] {
  const items: string[] = [];
  for (const match of run.matches) {
    const text = group === 0 ? match.text : match.groups[group - 1]?.text;
    if (text !== undefined) items.push(text);
  }
  return unique ? [...new Set(items)] : items;
}

/**
 * The state of the regex tester: the pattern, its flags, the text to test and the
 * replacement. The pattern is read here at once (its mistakes, its groups, its
 * explanation); it runs on the text in a worker, after a pause in typing, so that a pattern
 * that backtracks without end never freezes the page. Nothing is stored, nothing goes into
 * the address.
 */
export class RegexSession implements Store<RegexState> {
  #state: RegexState;
  readonly #listeners = new Set<() => void>();
  readonly #runner: RegexRunner;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #ticket = 0;
  #started = false;
  /** The text is still the example or a sample of the library: a new pattern may replace it. */
  #textIsSample = true;

  constructor(runner: RegexRunner, start: RegexStart) {
    this.#runner = runner;
    this.#state = {
      ...EXAMPLE,
      view: start.view,
      panel: start.panel,
      escapeText: '',
      escaped: '',
      listGroup: 0,
      listUnique: false,
      ...readPattern(EXAMPLE.source, EXAMPLE.flags),
      result: undefined,
      pending: false,
      failure: undefined,
    };
  }

  /** Runs the example: a session React builds and throws away runs nothing. */
  start(): void {
    if (this.#started) return;
    this.#started = true;
    this.#run();
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): RegexState {
    return this.#state;
  }

  setSource(source: string): void {
    if (source === this.#state.source) return;
    this.#set({ source, ...this.#pattern(source, this.#state.flags) });
    this.#later();
  }

  toggleFlag(flag: RegexFlag): void {
    const flags = toggleFlag(this.#state.flags, flag);
    this.#set({ flags, ...this.#pattern(this.#state.source, flags) });
    this.#run();
  }

  setText(text: string): void {
    if (text === this.#state.text) return;
    this.#textIsSample = false;
    this.#set({ text });
    this.#later();
  }

  setReplacement(replacement: string): void {
    if (replacement === this.#state.replacement) return;
    this.#set({ replacement });
    this.#later();
  }

  setView(view: ResultView): void {
    this.#set({ view });
  }

  /** Opens a panel, or closes it when it is open. */
  togglePanel(panel: RegexPanel): void {
    this.#set({ panel: this.#state.panel === panel ? undefined : panel });
  }

  /** A pattern of the library, with its sample unless a text of the user's own is there. */
  loadPattern(id: LibraryId): void {
    const entry = REGEX_LIBRARY.find((each) => each.id === id);
    if (entry === undefined) return;
    const { source, flags, sample } = entry;
    this.#set({
      source,
      flags,
      // The example's replacement names groups the new pattern may not have.
      ...(this.#state.replacement === EXAMPLE.replacement ? { replacement: '' } : {}),
      ...(this.#textIsSample || this.#state.text === '' ? { text: sample } : {}),
      panel: undefined,
      ...this.#pattern(source, flags),
    });
    if (this.#state.text === sample) this.#textIsSample = true;
    this.#run();
  }

  setListGroup(listGroup: number): void {
    this.#set({ listGroup });
  }

  setListUnique(listUnique: boolean): void {
    this.#set({ listUnique });
  }

  setEscapeText(escapeText: string): void {
    this.#set({ escapeText, escaped: escapeRegex(escapeText) });
  }

  /** The escaped text becomes the pattern. */
  useEscaped(): void {
    const source = this.#state.escaped;
    this.#set({ source, panel: undefined, ...this.#pattern(source, this.#state.flags) });
    this.#run();
  }

  /** Empties the pattern, the text and the replacement; the flags stay. */
  clear(): void {
    this.#textIsSample = false;
    this.#set({ source: '', text: '', replacement: '', ...this.#pattern('', this.#state.flags) });
    this.#run();
  }

  /** Stops waiting: the page is leaving. */
  dispose(): void {
    clearTimeout(this.#timer);
    this.#ticket += 1;
  }

  /** What a new pattern says; the list goes back to the whole match if its group is gone. */
  #pattern(source: string, flags: string): PatternFacts & Pick<RegexState, 'listGroup'> {
    const facts = readPattern(source, flags);
    const { listGroup } = this.#state;
    return { ...facts, listGroup: listGroup > facts.groups.length ? 0 : listGroup };
  }

  /** Runs after a pause in typing; an invalid pattern clears the results at once. */
  #later(): void {
    clearTimeout(this.#timer);
    if (!this.#runnable()) {
      this.#run();
      return;
    }
    this.#set({ pending: true });
    this.#timer = setTimeout(() => {
      this.#run();
    }, TYPING_PAUSE_MS);
  }

  #runnable(): boolean {
    return this.#state.source !== '' && this.#state.problem === undefined;
  }

  #run(): void {
    clearTimeout(this.#timer);
    const ticket = ++this.#ticket;
    if (!this.#runnable()) {
      this.#set({ result: undefined, pending: false, failure: undefined });
      return;
    }
    const { source, flags, text, replacement } = this.#state;
    this.#set({ pending: true, failure: undefined });
    this.#runner.run({ source, flags, text, replacement }).then(
      (result) => {
        if (ticket !== this.#ticket) return;
        if (result.ok) {
          this.#set({ result: result.run, pending: false });
        } else {
          this.#set({ result: undefined, problem: result.problem, pending: false });
        }
      },
      (error: unknown) => {
        if (ticket !== this.#ticket) return;
        const failure: RegexFailure =
          error instanceof RegexWorkerError ? error.failure : { code: 'worker-failed' };
        // A newer run took its place: its answer is the one to wait for.
        if (failure.code === 'superseded') return;
        this.#set({ result: undefined, pending: false, failure });
      },
    );
  }

  #set(patch: Partial<RegexState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}
