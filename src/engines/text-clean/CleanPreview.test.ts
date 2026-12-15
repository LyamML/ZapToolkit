import { describe, expect, it } from 'vitest';

import { previewOf } from './CleanPreview';

describe('previewOf', () => {
  it('says when the cleaning changed nothing', () => {
    const preview = previewOf('a\nb', 'a\nb');
    expect(preview.identical).toBe(true);
    expect(preview.rows).toEqual([]);
  });

  it('shows the lines changed, with the removed words marked', () => {
    const preview = previewOf('one\nkeep  two\nend', 'one\nkeep two\nend');
    expect(preview.identical).toBe(false);
    const removed = preview.rows.find((row) => row.kind === 'removed');
    expect(removed).toMatchObject({ kind: 'removed', old: { number: 2, text: 'keep  two' } });
    const marked = removed?.kind === 'removed' ? removed.old.parts : undefined;
    expect(marked?.some((part) => part.changed)).toBe(true);
    expect(preview.rows.find((row) => row.kind === 'added')).toMatchObject({
      new: { number: 2, text: 'keep two' },
    });
  });

  it('hides the unchanged lines far from a change behind a fold', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `line ${String(i)}`);
    const changed = lines.map((line, i) => (i === 15 ? `${line} ` : line));
    const preview = previewOf(lines.join('\n'), changed.join('\n'));
    expect(preview.rows.filter((row) => row.kind === 'fold')).toHaveLength(2);
    expect(preview.rows.length).toBeLessThan(10);
  });

  it('cuts a long preview and tells how many rows there were', () => {
    const before = Array.from({ length: 1000 }, (_, i) => `x${String(i)}  `).join('\n');
    const after = before.replace(/ +\n/g, '\n');
    const preview = previewOf(before, after, 50);
    expect(preview.rows).toHaveLength(50);
    expect(preview.totalRows).toBeGreaterThan(1000);
  });
});
