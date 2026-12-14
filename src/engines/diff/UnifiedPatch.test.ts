import { TextDiffer } from './TextDiff';
import { unifiedPatch } from './UnifiedPatch';

const differ = new TextDiffer();
const lines = (...items: string[]): string => items.map((item) => `${item}\n`).join('');
const NAMES = { oldName: 'a/before.txt', newName: 'b/after.txt' };

/** Every expected patch below is what `git diff --no-index` writes for the same texts. */
describe('unifiedPatch', () => {
  it('writes nothing for identical texts', () => {
    expect(unifiedPatch(differ.diff('a\nb\n', 'a\nb\n'), NAMES)).toBe('');
  });

  it('writes one hunk per group of changes, three lines of context around each', () => {
    const numbers = Array.from({ length: 20 }, (_, i) => String(i + 1));
    const edited = numbers
      .map((n) => ({ '2': 'two', '18': 'eighteen' })[n] ?? n)
      .filter((n) => n !== '10');
    expect(unifiedPatch(differ.diff(lines(...numbers), lines(...edited)), NAMES)).toBe(
      lines(
        '--- a/before.txt',
        '+++ b/after.txt',
        '@@ -1,5 +1,5 @@',
        ' 1',
        '-2',
        '+two',
        ' 3',
        ' 4',
        ' 5',
        '@@ -7,7 +7,6 @@',
        ' 7',
        ' 8',
        ' 9',
        '-10',
        ' 11',
        ' 12',
        ' 13',
        '@@ -15,6 +14,6 @@',
        ' 15',
        ' 16',
        ' 17',
        '-18',
        '+eighteen',
        ' 19',
        ' 20',
      ),
    );
  });

  it('joins changes closer than twice the context into one hunk, and marks a missing line end', () => {
    const old = lines('one', 'two', 'three', 'four', 'five', 'six', 'seven');
    const changed = 'zero\none\ntwo\nthree\nfour\nfive\nSIX\nseven';
    expect(unifiedPatch(differ.diff(old, changed), NAMES)).toBe(
      lines(
        '--- a/before.txt',
        '+++ b/after.txt',
        '@@ -1,7 +1,8 @@',
        '+zero',
        ' one',
        ' two',
        ' three',
        ' four',
        ' five',
        '-six',
        '-seven',
        '+SIX',
        '+seven',
        '\\ No newline at end of file',
      ),
    );
  });

  it('marks a missing line end after the old line, and after a line of context', () => {
    expect(unifiedPatch(differ.diff('a\nb', 'a\nb\n'), NAMES)).toBe(
      lines(
        '--- a/before.txt',
        '+++ b/after.txt',
        '@@ -1,2 +1,2 @@',
        ' a',
        '-b',
        '\\ No newline at end of file',
        '+b',
      ),
    );
    expect(unifiedPatch(differ.diff('a\nb\nc', 'a\nB\nc'), { ...NAMES, context: 1 })).toBe(
      lines(
        '--- a/before.txt',
        '+++ b/after.txt',
        '@@ -1,3 +1,3 @@',
        ' a',
        '-b',
        '+B',
        ' c',
        '\\ No newline at end of file',
      ),
    );
  });

  it('numbers a hunk of an empty side from 0', () => {
    expect(unifiedPatch(differ.diff('a\n', ''), NAMES)).toBe(
      lines('--- a/before.txt', '+++ b/after.txt', '@@ -1 +0,0 @@', '-a'),
    );
    expect(unifiedPatch(differ.diff('', 'x\ny\n'), NAMES)).toBe(
      lines('--- a/before.txt', '+++ b/after.txt', '@@ -0,0 +1,2 @@', '+x', '+y'),
    );
  });
});
