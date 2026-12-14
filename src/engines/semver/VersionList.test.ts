import { Range } from './Range';
import { VersionList } from './VersionList';

const texts = (list: readonly { text: string }[]): string[] => list.map((entry) => entry.text);

describe('VersionList.read', () => {
  it('reads versions split by lines, spaces, commas and semicolons', () => {
    const list = VersionList.read('1.0.0, 2.0.0\n3.0.0;4.0.0\t5.0.0\r\n');
    expect(texts(list.entries)).toEqual(['1.0.0', '2.0.0', '3.0.0', '4.0.0', '5.0.0']);
  });

  it('reads what `npm view versions` and package files print', () => {
    const list = VersionList.read(`[ '1.0.0', "1.1.0",\n  '1.2.0' ]`);
    expect(texts(list.entries)).toEqual(['1.0.0', '1.1.0', '1.2.0']);
  });

  it('accepts the v of a tag, and says what is not a version', () => {
    const list = VersionList.read('v1.2.3 1.2 nope');
    expect(list.entries.map((entry) => entry.ok)).toEqual([true, false, false]);
    const [, short, nope] = list.entries;
    expect(!short?.ok && short?.problem.code).toBe('missing-part');
    expect(!nope?.ok && nope?.problem.code).toBe('not-a-number');
  });

  it('is empty for a blank text', () => {
    expect(VersionList.read(' \n ').entries).toEqual([]);
  });
});

describe('VersionList.sorted', () => {
  const list = VersionList.read('1.10.0 1.2.0 1.0.0-rc.1 1.0.0 oops 1.2.0+b 1.2.0+a');

  it('sorts by precedence, lowest first, and sets the invalid ones aside', () => {
    expect(texts(list.sorted('asc'))).toEqual([
      '1.0.0-rc.1',
      '1.0.0',
      '1.2.0',
      '1.2.0+b',
      '1.2.0+a',
      '1.10.0',
    ]);
    expect(texts(list.invalid)).toEqual(['oops']);
  });

  it('sorts the other way, and keeps equal versions in the order they came', () => {
    expect(texts(list.sorted('desc'))).toEqual([
      '1.10.0',
      '1.2.0',
      '1.2.0+b',
      '1.2.0+a',
      '1.0.0',
      '1.0.0-rc.1',
    ]);
  });

  it('knows the lowest and the highest', () => {
    expect(list.lowest?.text).toBe('1.0.0-rc.1');
    expect(list.highest?.text).toBe('1.10.0');
    expect(VersionList.read('x').highest).toBeUndefined();
  });
});

describe('VersionList.check', () => {
  it('tells for each version whether a range allows it, and which is the highest', () => {
    const list = VersionList.read('1.0.0 1.5.0 2.0.0 1.7.0-beta oops');
    const range = Range.parse('^1.0.0');
    if (!range.ok) throw new Error('range');
    const check = list.check(range.value);
    expect(check.entries.map((item) => [item.entry.text, item.satisfied])).toEqual([
      ['1.0.0', true],
      ['1.5.0', true],
      ['2.0.0', false],
      ['1.7.0-beta', false],
      ['oops', false],
    ]);
    expect(check.max?.text).toBe('1.5.0');
    expect(check.count).toBe(2);
    expect(list.check(range.value, { includePrerelease: true }).max?.text).toBe('1.7.0-beta');
  });
});
