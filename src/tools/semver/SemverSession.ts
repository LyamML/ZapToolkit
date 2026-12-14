import { Range, type RangeProblem } from '../../engines/semver/Range';
import { Version, type BumpKind, type VersionProblem } from '../../engines/semver/Version';
import {
  VersionList,
  type ListEntry,
  type RangeCheck,
  type SortDirection,
  type ValidEntry,
} from '../../engines/semver/VersionList';
import type { Store } from '../../ui/store';

export const SEMVER_MODES = ['compare', 'parse', 'range'] as const;
export type SemverMode = (typeof SEMVER_MODES)[number];

export const BUMP_KINDS = [
  'major',
  'minor',
  'patch',
  'prerelease',
] as const satisfies readonly BumpKind[];

export interface CompareView {
  readonly total: number;
  readonly sorted: readonly ValidEntry[];
  readonly invalid: readonly ListEntry[];
  readonly lowest: ValidEntry | undefined;
  readonly highest: ValidEntry | undefined;
}

export type ParseView =
  | { readonly status: 'idle' }
  | {
      readonly status: 'invalid';
      readonly problem: VersionProblem;
      readonly suggestion: string | undefined;
    }
  | {
      readonly status: 'valid';
      readonly version: Version;
      readonly bumps: readonly { readonly kind: BumpKind; readonly result: string }[];
      /** False when the pre-release name typed is not a valid identifier, and so not used. */
      readonly preidValid: boolean;
    };

export type RangeView =
  | { readonly status: 'idle' }
  | { readonly status: 'invalid'; readonly problem: RangeProblem }
  | { readonly status: 'ok'; readonly range: Range; readonly check: RangeCheck | undefined };

export interface SemverState {
  readonly mode: SemverMode;
  readonly list: string;
  readonly direction: SortDirection;
  readonly version: string;
  readonly preid: string;
  readonly rangeText: string;
  readonly candidates: string;
  readonly includePrerelease: boolean;
  readonly compare: CompareView;
  readonly parse: ParseView;
  readonly range: RangeView;
}

type Inputs = Pick<
  SemverState,
  | 'mode'
  | 'list'
  | 'direction'
  | 'version'
  | 'preid'
  | 'rangeText'
  | 'candidates'
  | 'includePrerelease'
>;

const PREID = /^(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)$/;

const EXAMPLES = {
  list: '1.0.0\n1.10.0\n1.2.0\n1.0.0-rc.1\n1.0.0-beta.11\n1.0.0-beta.2\n2.0.0-alpha\nv1.9.3',
  version: '1.4.2-beta.3+build.7',
  rangeText: '^1.2.3',
  candidates: '1.2.2\n1.2.3\n1.4.0\n1.9.9\n2.0.0\n2.1.0-beta.1',
} as const;

function compareView(inputs: Inputs): CompareView {
  const list = VersionList.read(inputs.list);
  return {
    total: list.entries.length,
    sorted: list.sorted(inputs.direction),
    invalid: list.invalid,
    lowest: list.lowest,
    highest: list.highest,
  };
}

function parseView(inputs: Inputs): ParseView {
  const text = inputs.version.trim();
  if (text === '') return { status: 'idle' };
  const parsed = Version.parse(text);
  if (!parsed.ok) {
    const suggestion = parsed.problem.code === 'leading-v' ? text.slice(1) : undefined;
    return { status: 'invalid', problem: parsed.problem, suggestion };
  }
  const preid = inputs.preid.trim();
  const preidValid = preid === '' || PREID.test(preid);
  const bumps = BUMP_KINDS.map((kind) => ({
    kind,
    result: parsed.value
      .bump(kind, kind === 'prerelease' && preidValid && preid !== '' ? preid : undefined)
      .toString(),
  }));
  return { status: 'valid', version: parsed.value, bumps, preidValid };
}

function rangeView(inputs: Inputs): RangeView {
  if (inputs.rangeText.trim() === '') return { status: 'idle' };
  const parsed = Range.parse(inputs.rangeText);
  if (!parsed.ok) return { status: 'invalid', problem: parsed.problem };
  const list = VersionList.read(inputs.candidates);
  const check =
    list.entries.length === 0
      ? undefined
      : list.check(parsed.value, { includePrerelease: inputs.includePrerelease });
  return { status: 'ok', range: parsed.value, check };
}

function stateOf(inputs: Inputs): SemverState {
  // Only the mode on show is worked out: the others are empty or unchanged.
  const idle = { status: 'idle' } as const;
  return {
    ...inputs,
    compare:
      inputs.mode === 'compare'
        ? compareView(inputs)
        : { total: 0, sorted: [], invalid: [], lowest: undefined, highest: undefined },
    parse: inputs.mode === 'parse' ? parseView(inputs) : idle,
    range: inputs.mode === 'range' ? rangeView(inputs) : idle,
  };
}

/**
 * The semantic versions tool: a list to sort, a version to read and bump, a range to check
 * versions against. Everything is worked out as it is typed; each mode keeps its own inputs.
 */
export class SemverSession implements Store<SemverState> {
  #state: SemverState;
  readonly #listeners = new Set<() => void>();

  constructor(mode: SemverMode) {
    this.#state = stateOf({
      mode,
      list: '',
      direction: 'asc',
      version: '',
      preid: '',
      rangeText: '',
      candidates: '',
      includePrerelease: false,
    });
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): SemverState {
    return this.#state;
  }

  setMode(mode: SemverMode): void {
    this.#set({ mode });
  }

  setList(list: string): void {
    this.#set({ list });
  }

  setDirection(direction: SortDirection): void {
    this.#set({ direction });
  }

  setVersion(version: string): void {
    this.#set({ version });
  }

  setPreid(preid: string): void {
    this.#set({ preid });
  }

  setRangeText(rangeText: string): void {
    this.#set({ rangeText });
  }

  setCandidates(candidates: string): void {
    this.#set({ candidates });
  }

  setIncludePrerelease(includePrerelease: boolean): void {
    this.#set({ includePrerelease });
  }

  /** Empties the inputs of the mode on show. */
  clear(): void {
    switch (this.#state.mode) {
      case 'compare':
        this.#set({ list: '' });
        break;
      case 'parse':
        this.#set({ version: '', preid: '' });
        break;
      case 'range':
        this.#set({ rangeText: '', candidates: '' });
        break;
    }
  }

  /** Fills the mode on show with a small example. */
  loadExample(): void {
    switch (this.#state.mode) {
      case 'compare':
        this.#set({ list: EXAMPLES.list });
        break;
      case 'parse':
        this.#set({ version: EXAMPLES.version, preid: '' });
        break;
      case 'range':
        this.#set({ rangeText: EXAMPLES.rangeText, candidates: EXAMPLES.candidates });
        break;
    }
  }

  #set(patch: Partial<Inputs>): void {
    const { mode, list, direction, version, preid, rangeText, candidates, includePrerelease } =
      this.#state;
    this.#state = stateOf({
      mode,
      list,
      direction,
      version,
      preid,
      rangeText,
      candidates,
      includePrerelease,
      ...patch,
    });
    for (const listener of this.#listeners) listener();
  }
}
