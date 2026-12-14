import { Range } from './Range';
import { Version } from './Version';

function range(text: string): Range {
  const result = Range.parse(text);
  if (!result.ok) throw new Error(`${text}: ${result.problem.code}`);
  return result.value;
}

function version(text: string): Version {
  const result = Version.parse(text);
  if (!result.ok) throw new Error(text);
  return result.value;
}

function satisfies(text: string, candidate: string, includePrerelease = false): boolean {
  return range(text).test(version(candidate), { includePrerelease });
}

describe('Range normal form', () => {
  // The expansions the npm documentation gives for each shorthand.
  it.each([
    ['^1.2.3', '>=1.2.3 <2.0.0'],
    ['^1.2.0', '>=1.2.0 <2.0.0'],
    ['^0.2.3', '>=0.2.3 <0.3.0'],
    ['^0.0.3', '>=0.0.3 <0.0.4'],
    ['^0.0', '>=0.0.0 <0.1.0'],
    ['^0', '>=0.0.0 <1.0.0'],
    ['^1.2.x', '>=1.2.0 <2.0.0'],
    ['^0.0.x', '>=0.0.0 <0.1.0'],
    ['^0.x', '>=0.0.0 <1.0.0'],
    ['^1.x', '>=1.0.0 <2.0.0'],
    ['^1.2.3-beta.2', '>=1.2.3-beta.2 <2.0.0'],
    ['^0.0.3-beta', '>=0.0.3-beta <0.0.4'],
    ['~1.2.3', '>=1.2.3 <1.3.0'],
    ['~1.2', '>=1.2.0 <1.3.0'],
    ['~1', '>=1.0.0 <2.0.0'],
    ['~0', '>=0.0.0 <1.0.0'],
    ['~0.2.3', '>=0.2.3 <0.3.0'],
    ['~1.2.3-beta.2', '>=1.2.3-beta.2 <1.3.0'],
    ['~>1.2.3', '>=1.2.3 <1.3.0'],
    ['1.2.x', '>=1.2.0 <1.3.0'],
    ['1.2.*', '>=1.2.0 <1.3.0'],
    ['1.2', '>=1.2.0 <1.3.0'],
    ['1.x', '>=1.0.0 <2.0.0'],
    ['1', '>=1.0.0 <2.0.0'],
    ['*', '*'],
    ['x', '*'],
    ['X', '*'],
    ['', '*'],
    ['  ', '*'],
    ['1.2.3', '1.2.3'],
    ['=1.2.3', '1.2.3'],
    ['v1.2.3', '1.2.3'],
    ['>1.2.3', '>1.2.3'],
    ['>=1.2.3', '>=1.2.3'],
    ['<1.2.3', '<1.2.3'],
    ['<=1.2.3', '<=1.2.3'],
    ['>1.2', '>=1.3.0'],
    ['>1', '>=2.0.0'],
    ['>=1.2', '>=1.2.0'],
    ['>=1', '>=1.0.0'],
    ['<1.2', '<1.2.0'],
    ['<1', '<1.0.0'],
    ['<=1.2', '<1.3.0'],
    ['<=1', '<2.0.0'],
    ['>=*', '*'],
    ['<=*', '*'],
    ['>*', '<0.0.0'],
    ['<*', '<0.0.0'],
    ['>= 1.2.3', '>=1.2.3'],
    ['>=1.2.3 <2.0.0', '>=1.2.3 <2.0.0'],
    ['  >=1.2.3    <2.0.0 ', '>=1.2.3 <2.0.0'],
    ['1.2.3 - 2.3.4', '>=1.2.3 <=2.3.4'],
    ['1.2 - 2.3.4', '>=1.2.0 <=2.3.4'],
    ['1.2.3 - 2.3', '>=1.2.3 <2.4.0'],
    ['1.2.3 - 2', '>=1.2.3 <3.0.0'],
    ['1 - 2', '>=1.0.0 <3.0.0'],
    ['1.2.3 - x', '>=1.2.3'],
    ['* - 2', '<3.0.0'],
    ['^1.2.3 || ~2.0.0', '>=1.2.3 <2.0.0 || >=2.0.0 <2.1.0'],
    ['1.2.3||2.x||', '1.2.3 || >=2.0.0 <3.0.0 || *'],
  ])('writes %j as %j', (text, normal) => {
    expect(range(text).toString()).toBe(normal);
  });
});

describe('Range.parse problems', () => {
  it.each([
    ['foo', 'invalid-term'],
    ['>=1.2.3 foo', 'invalid-term'],
    ['1.2.3-', 'invalid-term'],
    ['1.2-beta', 'invalid-term'],
    ['^', 'invalid-term'],
    ['>=>1.2', 'invalid-term'],
    ['1.2.3 - ', 'invalid-term'],
    ['>=1 - 2', 'bad-hyphen'],
    ['1 - 2 - 3', 'bad-hyphen'],
  ])('refuses %j with %s', (text, code) => {
    const result = Range.parse(text);
    expect(result.ok ? undefined : result.problem.code).toBe(code);
  });

  it('names the term at fault, and why a full version is wrong', () => {
    const result = Range.parse('^1.2.3 || >=1.2.03');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problem.term).toBe('>=1.2.03');
      expect(result.problem.reason?.code).toBe('leading-zero');
    }
    const other = Range.parse('hello');
    expect(!other.ok && other.problem.reason).toBeUndefined();
  });
});

describe('Range.test', () => {
  it.each([
    ['^1.2.3', '1.2.3', true],
    ['^1.2.3', '1.9.9', true],
    ['^1.2.3', '1.2.2', false],
    ['^1.2.3', '2.0.0', false],
    ['^0.2.3', '0.2.9', true],
    ['^0.2.3', '0.3.0', false],
    ['^0.0.3', '0.0.3', true],
    ['^0.0.3', '0.0.4', false],
    ['~1.2.3', '1.2.9', true],
    ['~1.2.3', '1.3.0', false],
    ['1.x', '1.99.0', true],
    ['1.x', '2.0.0', false],
    ['*', '9.9.9', true],
    ['>1.2.3 <1.3.0', '1.2.4', true],
    ['>1.2.3 <1.3.0', '1.2.3', false],
    ['1.2.3 - 2.3.4', '2.3.4', true],
    ['1.2.3 - 2.3.4', '2.3.5', false],
    ['1.2.3 - 2.3', '2.3.99', true],
    ['<1.0.0 || >=2.0.0', '1.5.0', false],
    ['<1.0.0 || >=2.0.0', '0.5.0', true],
    ['<1.0.0 || >=2.0.0', '2.0.0', true],
    ['=1.2.3', '1.2.3+build', true],
    ['>1.2.3', '1.2.3+build', false],
    ['>*', '1.0.0', false],
  ])('%s against %s gives %s', (text, candidate, expected) => {
    expect(satisfies(text, candidate)).toBe(expected);
  });

  describe('pre-releases', () => {
    it('keeps a pre-release out unless a comparator names one of the same version', () => {
      expect(satisfies('^1.2.3', '1.3.0-beta.1')).toBe(false);
      expect(satisfies('*', '1.0.0-beta')).toBe(false);
      expect(satisfies('>=1.2.3-alpha', '1.2.3-beta')).toBe(true);
      expect(satisfies('>=1.2.3-alpha', '1.2.4-beta')).toBe(false);
      expect(satisfies('^1.2.3-beta.2', '1.2.3-beta.4')).toBe(true);
      expect(satisfies('^1.2.3-beta.2', '1.2.3-beta.1')).toBe(false);
      expect(satisfies('^1.2.3-beta.2', '1.2.4-beta.1')).toBe(false);
      expect(satisfies('^1.2.3-beta.2', '1.2.4')).toBe(true);
    });

    it('does not let the pre-releases of the next major in', () => {
      expect(satisfies('^1.2.3', '2.0.0-rc.1')).toBe(false);
      expect(satisfies('^1.2.3', '2.0.0-rc.1', true)).toBe(false);
      expect(satisfies('<2.0.0', '2.0.0-rc.1', true)).toBe(true);
    });

    it('lets them in when asked, as `npm --include-prerelease` does', () => {
      expect(satisfies('^1.2.3', '1.3.0-beta.1', true)).toBe(true);
      expect(satisfies('*', '1.0.0-beta', true)).toBe(true);
      expect(satisfies('^1.2.3', '1.2.3-beta', true)).toBe(false);
    });

    it('judges each comparator set apart', () => {
      expect(satisfies('^1.0.0 || >=2.0.0-beta.1 <2.0.0', '2.0.0-beta.2')).toBe(true);
      expect(satisfies('>=2.0.0-beta.1 <3.0.0 || ^1.0.0', '1.5.0-x')).toBe(false);
    });
  });
});

describe('Range structure', () => {
  it('keeps what was written next to what it means', () => {
    const { sets } = range('^1.2.3 <1.9.0 || 2.x');
    expect(sets).toHaveLength(2);
    const [first, second] = sets;
    expect(first?.terms.map((term) => [term.source, term.kind])).toEqual([
      ['^1.2.3', 'caret'],
      ['<1.9.0', 'comparison'],
    ]);
    expect(first?.terms[0]?.comparators.map(String)).toEqual(['>=1.2.3', '<2.0.0']);
    expect(second?.terms.map((term) => [term.source, term.kind])).toEqual([['2.x', 'wildcard']]);
  });

  it.each([
    ['~1.2.3', 'tilde'],
    ['1.2.3 - 2.0.0', 'hyphen'],
    ['1.2.3', 'exact'],
    ['=1.2.3', 'exact'],
    ['*', 'any'],
    ['x', 'any'],
    ['', 'any'],
    ['>=*', 'any'],
    ['>*', 'none'],
  ])('calls %j a %s term', (text, kind) => {
    expect(range(text).sets[0]?.terms[0]?.kind).toBe(kind);
  });

  it('hides the technical -0 of an excluded upper bound', () => {
    const comparator = range('^1.2.3').sets[0]?.terms[0]?.comparators[1];
    expect(comparator?.toString()).toBe('<2.0.0');
    expect(comparator?.version.toString()).toBe('2.0.0-0');
  });
});

describe('Range selection', () => {
  const versions = ['1.0.0', '1.2.3', '1.9.0', '2.0.0', '2.1.0-beta.1', 'junk'].map((text) =>
    Version.parse(text),
  );
  const valid = versions.flatMap((parsed) => (parsed.ok ? [parsed.value] : []));

  it('picks the highest version that satisfies the range', () => {
    expect(range('^1.0.0').maxSatisfying(valid)?.toString()).toBe('1.9.0');
    expect(range('>=2.0.0-0').maxSatisfying(valid, { includePrerelease: true })?.toString()).toBe(
      '2.1.0-beta.1',
    );
    expect(range('>=2.0.0-0').maxSatisfying(valid)?.toString()).toBe('2.0.0');
    expect(range('^3.0.0').maxSatisfying(valid)).toBeUndefined();
  });

  it('keeps the first of several versions of the same precedence', () => {
    const first = version('1.0.0+a');
    const second = version('1.0.0+b');
    expect(range('1.x').maxSatisfying([first, second])).toBe(first);
  });
});
