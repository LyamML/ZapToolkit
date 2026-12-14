import { Version, type VersionProblemCode } from './Version';

function parsed(text: string): Version {
  const result = Version.parse(text);
  if (!result.ok) throw new Error(`${text}: ${result.problem.code}`);
  return result.value;
}

function problemOf(text: string): VersionProblemCode | undefined {
  const result = Version.parse(text);
  return result.ok ? undefined : result.problem.code;
}

describe('Version.parse', () => {
  it('reads the three numbers, the pre-release and the build', () => {
    const version = parsed('1.2.3-beta.4+exp.sha.5114f85');
    expect([version.major, version.minor, version.patch]).toEqual([1, 2, 3]);
    expect(version.prerelease).toEqual(['beta', '4']);
    expect(version.build).toEqual(['exp', 'sha', '5114f85']);
    expect(version.toString()).toBe('1.2.3-beta.4+exp.sha.5114f85');
  });

  // The valid examples of the SemVer 2.0.0 specification (and its test suites).
  it.each([
    '0.0.4',
    '1.2.3',
    '10.20.30',
    '1.1.2-prerelease+meta',
    '1.1.2+meta',
    '1.1.2+meta-valid',
    '1.0.0-alpha',
    '1.0.0-beta',
    '1.0.0-alpha.beta',
    '1.0.0-alpha.beta.1',
    '1.0.0-alpha.1',
    '1.0.0-alpha0.valid',
    '1.0.0-alpha.0valid',
    '1.0.0-alpha-a.b-c-somethinglong+build.1-aef.1-its-okay',
    '1.0.0-rc.1+build.1',
    '2.0.0-rc.1+build.123',
    '1.2.3-beta',
    '10.2.3-DEV-SNAPSHOT',
    '1.2.3-SNAPSHOT-123',
    '1.0.0',
    '2.0.0+build.1848',
    '2.0.1-alpha.1227',
    '1.0.0-alpha+beta',
    '1.2.3----RC-SNAPSHOT.12.9.1--.12+788',
    '1.2.3----R-S.12.9.1--.12+meta',
    '1.2.3----RC-SNAPSHOT.12.9.1--.12',
    '1.0.0+0.build.1-rc.10000aaa-kk-0.1',
    '1.0.0-0A.is.legal',
    '1.0.0-0.3.7',
    '1.0.0-x.7.z.92',
    '1.0.0-x-y-z.--',
    '1.0.0-alpha+001',
    '1.0.0+20130313144700',
    '1.0.0-beta+exp.sha.5114f85',
    '1.0.0+21AF26D3----117B344092BD',
  ])('accepts %s', (text) => {
    expect(problemOf(text)).toBeUndefined();
    expect(parsed(text).toString()).toBe(text);
  });

  // The invalid examples of the same suites, with the reason each one gets.
  it.each<[string, VersionProblemCode]>([
    ['', 'empty'],
    ['1', 'missing-part'],
    ['1.2', 'missing-part'],
    ['1.2.3-0123', 'identifier-leading-zero'],
    ['1.2.3-0123.0123', 'identifier-leading-zero'],
    ['1.1.2+.123', 'empty-identifier'],
    ['+invalid', 'empty-part'],
    ['-invalid', 'empty-part'],
    ['-invalid+invalid', 'empty-part'],
    ['-invalid.01', 'empty-part'],
    ['alpha', 'not-a-number'],
    ['alpha.beta.1', 'not-a-number'],
    ['alpha+beta', 'not-a-number'],
    ['alpha_beta', 'not-a-number'],
    ['1.0.0-alpha_beta', 'bad-character'],
    ['1.0.0-alpha..', 'empty-identifier'],
    ['1.0.0-alpha..1', 'empty-identifier'],
    ['01.1.1', 'leading-zero'],
    ['1.01.1', 'leading-zero'],
    ['1.1.01', 'leading-zero'],
    ['1.2.3.DEV', 'not-a-number'],
    ['1.2.3.4', 'too-many-parts'],
    ['1.2-SNAPSHOT', 'missing-part'],
    ['1.2.31.2.3----RC-SNAPSHOT.12.09.1--..12+788', 'too-many-parts'],
    ['-1.0.3-gamma+b7718', 'empty-part'],
    ['+justmeta', 'empty-part'],
    ['9.8.7+meta+meta', 'bad-character'],
    ['9.8.7-whatever+meta+meta', 'bad-character'],
    ['1..3', 'empty-part'],
    ['1.0.0-', 'empty-prerelease'],
    ['1.0.0+', 'empty-build'],
    ['v1.2.3', 'leading-v'],
    ['1.x.3', 'not-a-number'],
    [' 1.2.3', 'not-a-number'],
    ['1.0.0-é', 'bad-character'],
    ['99999999999999999999999.9.9', 'too-large'],
  ])('refuses %j for %s', (text, code) => {
    expect(problemOf(text)).toBe(code);
  });

  it('says which piece is wrong', () => {
    const result = Version.parse('1.0.0-alpha_beta');
    expect(!result.ok && result.problem.detail).toBe('alpha_beta');
    const missing = Version.parse('1.2');
    expect(!missing.ok && missing.problem.detail).toBe('patch');
    const empty = Version.parse('1..3');
    expect(!empty.ok && empty.problem.detail).toBe('minor');
  });

  it('accepts a leading v or = only when asked to, as tags have them', () => {
    expect(Version.parseLoose('v1.2.3')).toEqual(Version.parse('1.2.3'));
    expect(Version.parseLoose('=1.2.3').ok).toBe(true);
    expect(Version.parseLoose('1.2').ok).toBe(false);
  });
});

describe('Version precedence', () => {
  const ordered = [
    '1.0.0-alpha',
    '1.0.0-alpha.1',
    '1.0.0-alpha.beta',
    '1.0.0-beta',
    '1.0.0-beta.2',
    '1.0.0-beta.11',
    '1.0.0-rc.1',
    '1.0.0',
    '2.0.0',
    '2.1.0',
    '2.1.1',
  ];

  it('follows the order of the specification, whatever the pair', () => {
    for (let low = 0; low < ordered.length; low++) {
      for (let high = 0; high < ordered.length; high++) {
        const a = parsed(ordered[low] ?? '');
        const b = parsed(ordered[high] ?? '');
        expect(Math.sign(a.compare(b)), `${a.toString()} ${b.toString()}`).toBe(
          Math.sign(low - high),
        );
      }
    }
  });

  it('compares numbers as numbers, not as text', () => {
    expect(parsed('1.10.0').compare(parsed('1.9.0'))).toBeGreaterThan(0);
    expect(parsed('1.0.0-rc.10').compare(parsed('1.0.0-rc.9'))).toBeGreaterThan(0);
    expect(
      parsed('1.0.0-99999999999999999999999').compare(parsed('1.0.0-9999999999999999999999')),
    ).toBeGreaterThan(0);
  });

  it('puts a numeric identifier before a text one, and compares text as ASCII', () => {
    expect(parsed('1.0.0-1').compare(parsed('1.0.0-a'))).toBeLessThan(0);
    expect(parsed('1.0.0-B').compare(parsed('1.0.0-a'))).toBeLessThan(0);
  });

  it('ignores the build metadata', () => {
    const a = parsed('1.0.0+a');
    const b = parsed('1.0.0+b');
    expect(a.compare(b)).toBe(0);
    expect(a.equals(b)).toBe(true);
    expect(a.equals(parsed('1.0.1'))).toBe(false);
  });
});

describe('Version.bump', () => {
  const bump = (text: string, ...args: Parameters<Version['bump']>): string =>
    parsed(text)
      .bump(...args)
      .toString();

  it('raises the major, the minor or the patch, and resets what follows', () => {
    expect(bump('1.2.3', 'major')).toBe('2.0.0');
    expect(bump('1.2.3', 'minor')).toBe('1.3.0');
    expect(bump('1.2.3', 'patch')).toBe('1.2.4');
  });

  it('drops the build metadata', () => {
    expect(bump('1.2.3+build.5', 'patch')).toBe('1.2.4');
  });

  it('releases a pre-release instead of skipping its number', () => {
    expect(bump('2.0.0-rc.1', 'major')).toBe('2.0.0');
    expect(bump('1.3.0-rc.1', 'minor')).toBe('1.3.0');
    expect(bump('1.2.4-rc.1', 'patch')).toBe('1.2.4');
    // Not a pre-release of the next one: the next one is still to come.
    expect(bump('1.2.4-rc.1', 'minor')).toBe('1.3.0');
    expect(bump('1.2.4-rc.1', 'major')).toBe('2.0.0');
    expect(bump('1.3.0-rc.1', 'major')).toBe('2.0.0');
  });

  it('starts a pre-release on the next patch, with or without a name', () => {
    expect(bump('1.2.3', 'prerelease')).toBe('1.2.4-0');
    expect(bump('1.2.3', 'prerelease', 'beta')).toBe('1.2.4-beta.0');
  });

  it('counts up an existing pre-release', () => {
    expect(bump('1.2.4-0', 'prerelease')).toBe('1.2.4-1');
    expect(bump('1.2.4-beta.0', 'prerelease')).toBe('1.2.4-beta.1');
    expect(bump('1.2.4-beta.9', 'prerelease', 'beta')).toBe('1.2.4-beta.10');
    expect(bump('1.2.4-beta', 'prerelease')).toBe('1.2.4-beta.0');
    expect(bump('1.2.4-beta.1.x', 'prerelease')).toBe('1.2.4-beta.2.x');
    expect(bump('1.2.4-beta.99999999999999999999', 'prerelease')).toBe(
      '1.2.4-beta.100000000000000000000',
    );
  });

  it('switches to another name, and starts over', () => {
    expect(bump('1.2.4-alpha.3', 'prerelease', 'beta')).toBe('1.2.4-beta.0');
    expect(bump('1.2.4-beta', 'prerelease', 'beta')).toBe('1.2.4-beta.0');
  });

  it('leaves the version it was called on untouched', () => {
    const version = parsed('1.2.3');
    version.bump('major');
    expect(version.toString()).toBe('1.2.3');
  });
});
