import { Version, type Parsed, type VersionProblem } from './Version';

export type Operator = '<' | '<=' | '>' | '>=' | '=';

/** What a term of a range is written as, to explain it in the right words. */
export type TermKind =
  'any' | 'none' | 'exact' | 'comparison' | 'caret' | 'tilde' | 'wildcard' | 'hyphen';

export interface RangeProblem {
  readonly code: 'invalid-term' | 'bad-hyphen';
  /** The piece of the range at fault. */
  readonly term: string;
  /** For a full version that is not one, why. */
  readonly reason?: VersionProblem;
}

export interface TestOptions {
  /** Let pre-releases in without a comparator naming one, as `npm --include-prerelease`. */
  readonly includePrerelease?: boolean;
}

/** One condition on a version, such as `>=1.2.3`. */
export class Comparator {
  /**
   * `implicitFloor` marks an excluded upper bound the shorthands add: `<2.0.0` is kept as
   * `<2.0.0-0` so that the pre-releases of 2.0.0 stay out, and is written without the `-0`.
   */
  constructor(
    readonly operator: Operator,
    readonly version: Version,
    readonly implicitFloor = false,
  ) {}

  test(candidate: Version): boolean {
    const order = candidate.compare(this.version);
    switch (this.operator) {
      case '<':
        return order < 0;
      case '<=':
        return order <= 0;
      case '>':
        return order > 0;
      case '>=':
        return order >= 0;
      case '=':
        return order === 0;
    }
  }

  toString(): string {
    const shown = this.implicitFloor
      ? new Version(this.version.major, this.version.minor, this.version.patch).toString()
      : this.version.toString();
    return this.operator === '=' ? shown : `${this.operator}${shown}`;
  }
}

/** One word of a range, what it was written as, and the comparators it comes to. */
export interface RangeTerm {
  readonly source: string;
  readonly kind: TermKind;
  readonly comparators: readonly Comparator[];
}

/** Terms joined by spaces: a version must satisfy all of them. */
export class ComparatorSet {
  readonly comparators: readonly Comparator[];

  constructor(readonly terms: readonly RangeTerm[]) {
    this.comparators = terms.flatMap((term) => term.comparators);
  }

  test(candidate: Version, options: TestOptions = {}): boolean {
    if (!this.comparators.every((comparator) => comparator.test(candidate))) return false;
    if (!candidate.isPrerelease || options.includePrerelease === true) return true;
    // A pre-release is only for those who asked for one of that very version.
    return this.comparators.some(
      (comparator) =>
        comparator.version.isPrerelease &&
        comparator.version.major === candidate.major &&
        comparator.version.minor === candidate.minor &&
        comparator.version.patch === candidate.patch,
    );
  }

  toString(): string {
    return this.comparators.length === 0 ? '*' : this.comparators.join(' ');
  }
}

/** A version written in a range: parts may be missing or a wildcard. */
interface PartialVersion {
  readonly major: number | undefined;
  readonly minor: number | undefined;
  readonly patch: number | undefined;
  readonly prerelease: readonly string[];
}

const WILDCARD = /^[xX*]$/;
const PARTIAL =
  /^=?v?(\d+|[xX*])(?:\.(\d+|[xX*])(?:\.(\d+|[xX*])(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?)?)?$/;
const FULL_LOOKING = /^=?v?\d+\.\d+\.\d+[-+]/;
const OPERATOR = /^(<=|>=|<|>|=|\^|~>|~)?(.*)$/;

function numberOf(part: string | undefined): number | undefined {
  if (part === undefined || WILDCARD.test(part)) return undefined;
  const value = Number(part);
  return Number.isSafeInteger(value) ? value : undefined;
}

type PartialResult =
  | { readonly ok: true; readonly value: PartialVersion }
  | { readonly ok: false; readonly reason?: VersionProblem };

function readPartial(text: string): PartialResult {
  const match = PARTIAL.exec(text);
  if (match === null) {
    if (FULL_LOOKING.test(text)) {
      const result = Version.parseLoose(text);
      if (!result.ok) return { ok: false, reason: result.problem };
    }
    return { ok: false };
  }
  const [, major, minor, patch, prerelease] = match;
  if (prerelease !== undefined) {
    // A full version: the strict rules on identifiers apply.
    const result = Version.parseLoose(text);
    if (!result.ok) return { ok: false, reason: result.problem };
  }
  const zeroed = [major, minor, patch].find((part) => part !== undefined && /^0\d/.test(part));
  if (zeroed !== undefined) return { ok: false, reason: { code: 'leading-zero', detail: zeroed } };
  // Once a part is a wildcard, what follows it does not matter.
  const wildMajor = numberOf(major);
  const wildMinor = wildMajor === undefined ? undefined : numberOf(minor);
  const wildPatch = wildMinor === undefined ? undefined : numberOf(patch);
  return {
    ok: true,
    value: {
      major: wildMajor,
      minor: wildMinor,
      patch: wildPatch,
      prerelease: prerelease === undefined || wildPatch === undefined ? [] : prerelease.split('.'),
    },
  };
}

const at = (major: number, minor = 0, patch = 0, prerelease: readonly string[] = []): Version =>
  new Version(major, minor, patch, prerelease);

const lower = (version: Version, operator: Operator = '>='): Comparator =>
  new Comparator(operator, version);

/** An excluded upper bound that keeps the pre-releases of that version out too. */
const below = (version: Version): Comparator =>
  new Comparator('<', new Version(version.major, version.minor, version.patch, ['0']), true);

/** The comparators of `>=from`: nothing when it has no major. */
function lowerBound(partial: PartialVersion): Comparator[] {
  const { major, minor, patch, prerelease } = partial;
  return major === undefined ? [] : [lower(at(major, minor ?? 0, patch ?? 0, prerelease))];
}

/** The comparators of `<=to`, completed: `2.3` means up to the end of 2.3. */
function upperBound(partial: PartialVersion): Comparator[] {
  const { major, minor, patch, prerelease } = partial;
  if (major === undefined) return [];
  if (minor === undefined) return [below(at(major + 1))];
  if (patch === undefined) return [below(at(major, minor + 1))];
  return [new Comparator('<=', at(major, minor, patch, prerelease))];
}

function caret(partial: PartialVersion): Comparator[] {
  const { major, minor, patch } = partial;
  if (major === undefined) return [];
  const from = lowerBound(partial);
  // The first number that is not zero is the one a compatible change keeps.
  if (major > 0) return [...from, below(at(major + 1))];
  if (minor === undefined) return [...from, below(at(1))];
  if (minor > 0 || patch === undefined) return [...from, below(at(0, minor + 1))];
  return [...from, below(at(0, 0, patch + 1))];
}

function tilde(partial: PartialVersion): Comparator[] {
  const { major, minor } = partial;
  if (major === undefined) return [];
  return [
    ...lowerBound(partial),
    below(minor === undefined ? at(major + 1) : at(major, minor + 1)),
  ];
}

/** A partial version as the range of versions it stands for: `1.2` is `>=1.2.0 <1.3.0`. */
function wildcard(partial: PartialVersion): Comparator[] {
  const { major, minor, patch, prerelease } = partial;
  if (major === undefined) return [];
  if (minor === undefined) return [lower(at(major)), below(at(major + 1))];
  if (patch === undefined) return [lower(at(major, minor)), below(at(major, minor + 1))];
  return [new Comparator('=', at(major, minor, patch, prerelease))];
}

/** A comparison with a version that may be partial. `undefined` means nothing can satisfy it. */
function comparison(operator: Operator, partial: PartialVersion): Comparator[] | undefined {
  const { major, minor, patch, prerelease } = partial;
  if (major === undefined) return operator === '>' || operator === '<' ? undefined : [];
  const full = minor !== undefined && patch !== undefined;
  const version = at(major, minor ?? 0, patch ?? 0, prerelease);
  switch (operator) {
    case '>':
      if (full) return [new Comparator('>', version)];
      return [lower(minor === undefined ? at(major + 1) : at(major, minor + 1))];
    case '>=':
      return [lower(version)];
    case '<':
      return [full ? new Comparator('<', version) : below(version)];
    case '<=':
      return full ? [new Comparator('<=', version)] : upperBound(partial);
    case '=':
      return wildcard(partial);
  }
}

const NONE = [new Comparator('<', new Version(0, 0, 0, ['0']), true)];

/**
 * An npm range: sets of comparators joined by `||`. Reads `^`, `~`, `x` and `*`, partial versions,
 * hyphen ranges and the plain comparators, and writes them out as plain comparators.
 */
export class Range {
  private constructor(readonly sets: readonly ComparatorSet[]) {}

  static parse(text: string): Parsed<Range, RangeProblem> {
    const sets: ComparatorSet[] = [];
    for (const raw of text.split('||')) {
      const result = readSet(raw.trim());
      if (!result.ok) return result;
      sets.push(result.value);
    }
    return { ok: true, value: new Range(sets) };
  }

  /** Whether a version is allowed by at least one set of comparators. */
  test(candidate: Version, options: TestOptions = {}): boolean {
    return this.sets.some((set) => set.test(candidate, options));
  }

  /** The highest of the versions that satisfy the range, the first of those on a tie. */
  maxSatisfying(versions: readonly Version[], options: TestOptions = {}): Version | undefined {
    let best: Version | undefined;
    for (const candidate of versions) {
      if (this.test(candidate, options) && (best === undefined || best.compare(candidate) < 0)) {
        best = candidate;
      }
    }
    return best;
  }

  toString(): string {
    return this.sets.join(' || ');
  }
}

function problem(term: string, reason?: VersionProblem): { ok: false; problem: RangeProblem } {
  return {
    ok: false,
    problem: { code: 'invalid-term', term, ...(reason === undefined ? {} : { reason }) },
  };
}

function readSet(text: string): Parsed<ComparatorSet, RangeProblem> {
  if (text === '') return { ok: true, value: new ComparatorSet([any('')]) };
  if (/\s-\s/.test(text)) return readHyphen(text);
  // `>= 1.2.3` and `^ 1.2.3` are as good as `>=1.2.3`.
  const tokens = text.replace(/(<=|>=|<|>|=|\^|~>|~)\s+/g, '$1').split(/\s+/);
  const terms: RangeTerm[] = [];
  for (const token of tokens) {
    const term = readTerm(token);
    if (!term.ok) return term;
    terms.push(term.value);
  }
  // A lone `*` is the whole set; next to others it adds nothing.
  const real = terms.filter((term) => term.kind !== 'any');
  return { ok: true, value: new ComparatorSet(real.length === 0 ? terms.slice(0, 1) : real) };
}

function any(source: string): RangeTerm {
  return { source, kind: 'any', comparators: [] };
}

function readTerm(token: string): Parsed<RangeTerm, RangeProblem> {
  const [, operator = '', rest = ''] = OPERATOR.exec(token) ?? [];
  const partial = readPartial(rest);
  if (!partial.ok) return problem(token, 'reason' in partial ? partial.reason : undefined);
  const { value } = partial;
  const done = (
    kind: TermKind,
    comparators: Comparator[] | undefined,
  ): Parsed<RangeTerm, RangeProblem> => ({
    ok: true,
    value:
      comparators === undefined
        ? { source: token, kind: 'none', comparators: NONE }
        : { source: token, kind: comparators.length === 0 ? 'any' : kind, comparators },
  });
  switch (operator) {
    case '^':
      return done('caret', caret(value));
    case '~':
    case '~>':
      return done('tilde', tilde(value));
    case '':
    case '=': {
      const comparators = wildcard(value);
      const exact = comparators.length === 1 && comparators[0]?.operator === '=';
      return done(exact ? 'exact' : 'wildcard', comparators);
    }
    default:
      return done('comparison', comparison(operator as Operator, value));
  }
}

function readHyphen(text: string): Parsed<ComparatorSet, RangeProblem> {
  const match = /^([^\s<>=^~]\S*)\s+-\s+([^\s<>=^~]\S*)$/.exec(text);
  if (match === null) return { ok: false, problem: { code: 'bad-hyphen', term: text } };
  const [, fromText = '', toText = ''] = match;
  const from = readPartial(fromText);
  if (!from.ok) return problem(fromText, 'reason' in from ? from.reason : undefined);
  const to = readPartial(toText);
  if (!to.ok) return problem(toText, 'reason' in to ? to.reason : undefined);
  const comparators = [...lowerBound(from.value), ...upperBound(to.value)];
  const term: RangeTerm = {
    source: text,
    kind: comparators.length === 0 ? 'any' : 'hyphen',
    comparators,
  };
  return { ok: true, value: new ComparatorSet([term]) };
}
