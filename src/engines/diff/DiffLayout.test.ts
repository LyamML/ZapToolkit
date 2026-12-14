import { splitRows, unifiedRows, type SplitRow, type UnifiedRow } from './DiffLayout';
import { TextDiffer } from './TextDiff';

const differ = new TextDiffer();
const NONE = new Set<number>();
const numbered = (count: number, from = 1): string =>
  Array.from({ length: count }, (_, i) => `line ${String(from + i)}\n`).join('');

/** A row as a short text: `3|3 same`, `2|- change`, `fold 10`… */
function splitShape(row: SplitRow): string {
  if (row.kind === 'fold') return `fold ${String(row.count)}`;
  return `${String(row.old?.number ?? '-')}|${String(row.new?.number ?? '-')} ${row.kind}`;
}

function unifiedShape(row: UnifiedRow): string {
  switch (row.kind) {
    case 'fold':
      return `fold ${String(row.count)}`;
    case 'removed':
      return `-${row.old.text}`;
    case 'added':
      return `+${row.new.text}`;
    default:
      return ` ${row.old.text}`;
  }
}

describe('splitRows', () => {
  it('puts the old and the new line of a change side by side, a blank across from the extra', () => {
    const diff = differ.diff('a\nb\nc\nz\n', 'a\nx\nz\n');
    expect(splitRows(diff, { context: 3, expanded: NONE }).map(splitShape)).toEqual([
      '1|1 same',
      '2|2 change',
      '3|- change',
      '4|3 same',
    ]);
  });

  it('folds the unchanged lines far from any change, and unfolds them on demand', () => {
    const old = numbered(30);
    const changed = old.replace('line 15\n', 'line fifteen\n');
    const diff = differ.diff(old, changed);
    const rows = splitRows(diff, { context: 3, expanded: NONE });
    expect(rows.map(splitShape)).toEqual([
      'fold 11',
      '12|12 same',
      '13|13 same',
      '14|14 same',
      '15|15 change',
      '16|16 same',
      '17|17 same',
      '18|18 same',
      'fold 12',
    ]);
    const first = rows[0];
    expect(first?.kind).toBe('fold');
    const id = first?.kind === 'fold' ? first.id : -1;
    const open = splitRows(diff, { context: 3, expanded: new Set([id]) });
    expect(open).toHaveLength(rows.length - 1 + 11);
  });

  it('keeps a short run of unchanged lines between two changes whole', () => {
    const old = numbered(10);
    const changed = old.replace('line 2\n', 'two\n').replace('line 9\n', 'nine\n');
    const rows = splitRows(differ.diff(old, changed), { context: 3, expanded: NONE });
    expect(rows.some((row) => row.kind === 'fold')).toBe(false);
  });

  it('folds two identical texts whole', () => {
    expect(
      splitRows(differ.diff(numbered(50), numbered(50)), { context: 3, expanded: NONE }),
    ).toEqual([{ kind: 'fold', id: 0, count: 50 }]);
  });
});

describe('unifiedRows', () => {
  it('lists the removed lines of a change, then the added ones, between the same ones', () => {
    const diff = differ.diff('a\nb\nc\nz\n', 'a\nx\nz\n');
    expect(unifiedRows(diff, { context: 3, expanded: NONE }).map(unifiedShape)).toEqual([
      ' a',
      '-b',
      '-c',
      '+x',
      ' z',
    ]);
  });

  it('folds as the split view does', () => {
    const old = numbered(30);
    const diff = differ.diff(old, `${old}added\n`);
    expect(unifiedRows(diff, { context: 2, expanded: NONE }).map(unifiedShape)).toEqual([
      'fold 28',
      ' line 29',
      ' line 30',
      '+added',
    ]);
  });
});
