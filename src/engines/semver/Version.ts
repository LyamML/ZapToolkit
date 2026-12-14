/** Why a text is not a semantic version: a code for the page to word, and the piece at fault. */
export type VersionProblemCode =
  | 'empty'
  | 'leading-v'
  | 'empty-part'
  | 'not-a-number'
  | 'leading-zero'
  | 'too-large'
  | 'missing-part'
  | 'too-many-parts'
  | 'empty-prerelease'
  | 'empty-build'
  | 'empty-identifier'
  | 'identifier-leading-zero'
  | 'bad-character';

export interface VersionProblem {
  readonly code: VersionProblemCode;
  /** The piece at fault: an identifier, a number, or the name of the missing part. */
  readonly detail: string;
}

export type Parsed<T, P = VersionProblem> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly problem: P };

export type BumpKind = 'major' | 'minor' | 'patch' | 'prerelease';

const PART_NAMES = ['major', 'minor', 'patch'] as const;
const DIGITS = /^\d+$/;
const IDENTIFIER = /^[0-9A-Za-z-]*$/;

function fail(code: VersionProblemCode, detail = ''): { ok: false; problem: VersionProblem } {
  return { ok: false, problem: { code, detail } };
}

function isNumeric(identifier: string): boolean {
  return DIGITS.test(identifier);
}

/** Numeric identifiers have no leading zero, so the longer one is the greater. */
function compareNumeric(a: string, b: string): number {
  if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareIdentifiers(a: string, b: string): number {
  const numericA = isNumeric(a);
  const numericB = isNumeric(b);
  if (numericA && numericB) return compareNumeric(a, b);
  if (numericA) return -1;
  if (numericB) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Checks the dot-separated identifiers of a pre-release or of the build metadata. */
function identifiersProblem(
  identifiers: readonly string[],
  isPrerelease: boolean,
): VersionProblem | undefined {
  for (const identifier of identifiers) {
    if (identifier === '') return { code: 'empty-identifier', detail: '' };
    if (!IDENTIFIER.test(identifier)) return { code: 'bad-character', detail: identifier };
    if (
      isPrerelease &&
      isNumeric(identifier) &&
      identifier.length > 1 &&
      identifier.startsWith('0')
    ) {
      return { code: 'identifier-leading-zero', detail: identifier };
    }
  }
  return undefined;
}

/**
 * A version as SemVer 2.0.0 writes it: three numbers, an optional pre-release and optional build
 * metadata. Immutable; the numbers stay under 2^53, as npm and every tool require.
 */
export class Version {
  constructor(
    readonly major: number,
    readonly minor: number,
    readonly patch: number,
    readonly prerelease: readonly string[] = [],
    readonly build: readonly string[] = [],
  ) {}

  /** Reads a version exactly as the specification writes it, or says what is wrong. */
  static parse(text: string): Parsed<Version> {
    if (text === '') return fail('empty');
    if (/^[vV]\d/.test(text)) return fail('leading-v', text[0] ?? 'v');

    const plus = text.indexOf('+');
    const withoutBuild = plus === -1 ? text : text.slice(0, plus);
    const build = plus === -1 ? undefined : text.slice(plus + 1);
    const dash = withoutBuild.indexOf('-');
    const core = dash === -1 ? withoutBuild : withoutBuild.slice(0, dash);
    const prerelease = dash === -1 ? undefined : withoutBuild.slice(dash + 1);

    const parts = core.split('.');
    const numbers: number[] = [];
    for (const [index, part] of parts.entries()) {
      const name = PART_NAMES[index] ?? '';
      if (part === '') return fail('empty-part', name);
      if (!isNumeric(part)) return fail('not-a-number', part);
      if (part.length > 1 && part.startsWith('0')) return fail('leading-zero', part);
      const value = Number(part);
      if (!Number.isSafeInteger(value)) return fail('too-large', part);
      numbers.push(value);
    }
    if (parts.length > 3) return fail('too-many-parts', core);
    if (parts.length < 3) return fail('missing-part', PART_NAMES[parts.length] ?? '');

    let prereleaseIds: string[] = [];
    if (prerelease !== undefined) {
      if (prerelease === '') return fail('empty-prerelease');
      prereleaseIds = prerelease.split('.');
      const problem = identifiersProblem(prereleaseIds, true);
      if (problem !== undefined) return { ok: false, problem };
    }
    let buildIds: string[] = [];
    if (build !== undefined) {
      if (build === '') return fail('empty-build');
      buildIds = build.split('.');
      const problem = identifiersProblem(buildIds, false);
      if (problem !== undefined) return { ok: false, problem };
    }
    const [major = 0, minor = 0, patch = 0] = numbers;
    return { ok: true, value: new Version(major, minor, patch, prereleaseIds, buildIds) };
  }

  /** Like `parse`, but tolerates the "v" or "=" tags and package files put in front. */
  static parseLoose(text: string): Parsed<Version> {
    return Version.parse(text.replace(/^=?v?(?=\d)/, ''));
  }

  get isPrerelease(): boolean {
    return this.prerelease.length > 0;
  }

  /** Negative, zero or positive as this version has lower, equal or higher precedence. */
  compare(other: Version): number {
    return (
      Math.sign(this.major - other.major) ||
      Math.sign(this.minor - other.minor) ||
      Math.sign(this.patch - other.patch) ||
      this.#comparePrerelease(other)
    );
  }

  /** Same precedence: the build metadata is not part of it. */
  equals(other: Version): boolean {
    return this.compare(other) === 0;
  }

  /** The next version of a kind, the way `npm version` computes it. */
  bump(kind: BumpKind, identifier?: string): Version {
    const { major, minor, patch } = this;
    const released = !this.isPrerelease;
    switch (kind) {
      case 'major':
        // 2.0.0-rc.1 is already on its way to 2.0.0: releasing it is the bump.
        return minor !== 0 || patch !== 0 || released
          ? new Version(major + 1, 0, 0)
          : new Version(major, 0, 0);
      case 'minor':
        return patch !== 0 || released
          ? new Version(major, minor + 1, 0)
          : new Version(major, minor, 0);
      case 'patch':
        return released ? new Version(major, minor, patch + 1) : new Version(major, minor, patch);
      case 'prerelease':
        return this.#bumpPrerelease(identifier);
    }
  }

  toString(): string {
    const pre = this.prerelease.length > 0 ? `-${this.prerelease.join('.')}` : '';
    const build = this.build.length > 0 ? `+${this.build.join('.')}` : '';
    return `${String(this.major)}.${String(this.minor)}.${String(this.patch)}${pre}${build}`;
  }

  #bumpPrerelease(identifier: string | undefined): Version {
    const base = this.isPrerelease ? this : new Version(this.major, this.minor, this.patch + 1);
    const ids = [...base.prerelease];
    let counted = false;
    for (let index = ids.length - 1; index >= 0 && !counted; index--) {
      const id = ids[index] ?? '';
      if (isNumeric(id)) {
        ids[index] = (BigInt(id) + 1n).toString();
        counted = true;
      }
    }
    if (!counted) ids.push('0');
    let next = ids;
    if (identifier !== undefined && identifier !== '') {
      if (ids[0] !== identifier || !isNumeric(ids[1] ?? '')) next = [identifier, '0'];
    }
    return new Version(base.major, base.minor, base.patch, next);
  }

  #comparePrerelease(other: Version): number {
    const a = this.prerelease;
    const b = other.prerelease;
    // A pre-release comes before the release it leads to.
    if (a.length === 0 || b.length === 0) return Math.sign(b.length - a.length);
    for (let index = 0; index < Math.min(a.length, b.length); index++) {
      const order = compareIdentifiers(a[index] ?? '', b[index] ?? '');
      if (order !== 0) return order;
    }
    return Math.sign(a.length - b.length);
  }
}
