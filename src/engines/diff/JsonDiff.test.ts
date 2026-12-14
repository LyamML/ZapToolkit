import { JSON_LIMITS } from '../json/JsonLimits';
import { JsonDiffer, MAX_JSON_CHANGES, type JsonDiff } from './JsonDiff';

const differ = new JsonDiffer();

/** The changes as short lines: `~ $.a: 1 → 2`, `+ $.b: true`, `- $.c: null`. */
function listed(diff: JsonDiff): string[] {
  if (diff.status !== 'done') throw new Error(diff.status);
  return diff.changes.map((change) => {
    switch (change.kind) {
      case 'added':
        return `+ ${change.path}: ${change.new ?? '?'}`;
      case 'removed':
        return `- ${change.path}: ${change.old ?? '?'}`;
      default:
        return `~ ${change.path}: ${change.old ?? '?'} → ${change.new ?? '?'}`;
    }
  });
}

describe('JsonDiffer', () => {
  it('finds no change when only the order of keys and the layout differ', () => {
    const diff = differ.compare(
      '{"a": 1, "b": [1, 2], "c": {"x": null}}',
      '{"c":{"x":null},"b":[1,2],"a":1}',
    );
    expect(listed(diff)).toEqual([]);
    expect(diff).toMatchObject({ stats: { added: 0, removed: 0, changed: 0 } });
  });

  it('lists the values changed, added and removed, with their paths', () => {
    const diff = differ.compare(
      '{"name": "zap", "version": 1, "tags": {"old": true}, "first name": "Ana"}',
      '{"name": "Zap", "version": 2, "tags": {"new": true}, "first name": "Ana", "x": [1]}',
    );
    expect(listed(diff)).toEqual([
      '~ $.name: "zap" → "Zap"',
      '~ $.version: 1 → 2',
      '- $.tags.old: true',
      '+ $.tags.new: true',
      '+ $.x: [1]',
    ]);
    expect(diff).toMatchObject({ stats: { added: 2, removed: 1, changed: 2 } });
  });

  it('writes the paths of keys that are not plain names in brackets', () => {
    expect(listed(differ.compare('{"first name": 1}', '{"first name": 2}'))).toEqual([
      "~ $['first name']: 1 → 2",
    ]);
  });

  it('sees a change of kind of value as a change', () => {
    expect(listed(differ.compare('{"a": {"b": 1}}', '{"a": "b"}'))).toEqual([
      '~ $.a: {"b":1} → "b"',
    ]);
    expect(listed(differ.compare('[1]', '{"0": 1}'))).toEqual(['~ $: [1] → {"0":1}']);
  });

  it('compares numbers by their value, without rounding', () => {
    expect(listed(differ.compare('[1, 1.50, -0, 2e3]', '[1.0, 1.5, 0, 2000]'))).toEqual([]);
    expect(listed(differ.compare('[12345678901234567890]', '[12345678901234567891]'))).toEqual([
      '~ $[0]: 12345678901234567890 → 12345678901234567891',
    ]);
  });

  it('finds the items added to or removed from an array, the rest unmoved', () => {
    expect(listed(differ.compare('[1, 2, 3, 4]', '[1, 9, 2, 3]'))).toEqual([
      '+ $[1]: 9',
      '- $[3]: 4',
    ]);
  });

  it('follows a changed item of an array into its own values', () => {
    const diff = differ.compare(
      '{"users": [{"id": 1, "name": "Ana"}, {"id": 2, "name": "Bo"}]}',
      '{"users": [{"id": 1, "name": "Ana"}, {"id": 2, "name": "Bob"}]}',
    );
    expect(listed(diff)).toEqual(['~ $.users[1].name: "Bo" → "Bob"']);
  });

  it('keeps the last value of a key written twice, as browsers do', () => {
    expect(listed(differ.compare('{"a": 1, "a": 2}', '{"a": 2}'))).toEqual([]);
  });

  it('shortens long values', () => {
    const diff = differ.compare(`{"a": "${'x'.repeat(500)}"}`, '{"a": 1}');
    if (diff.status !== 'done') throw new Error(diff.status);
    const old = diff.changes[0]?.old ?? '';
    expect(old.length).toBeLessThanOrEqual(121);
    expect(old.endsWith('…')).toBe(true);
  });

  it('lists the first changes only, and counts them all', () => {
    const many = (value: number): string =>
      JSON.stringify(
        Object.fromEntries(Array.from({ length: 1500 }, (_, i) => [`k${String(i)}`, value])),
      );
    const diff = differ.compare(many(1), many(2));
    if (diff.status !== 'done') throw new Error(diff.status);
    expect(diff.changes).toHaveLength(MAX_JSON_CHANGES);
    expect(diff.stats.changed).toBe(1500);
  });

  it('waits for both sides, and says which one does not read', () => {
    expect(differ.compare('', '{}')).toEqual({ status: 'empty', old: true, new: false });
    expect(differ.compare('{}', '  ')).toEqual({ status: 'empty', old: false, new: true });
    expect(differ.compare('{"a": 1,}', '[')).toMatchObject({
      status: 'invalid',
      old: { code: 'syntax', issue: { code: 'trailing-comma', line: 1 } },
      new: { code: 'syntax', issue: { code: 'unexpected-end' } },
    });
    const invalid = differ.compare('{}', '{\n  "a": tru\n}');
    expect(invalid).toMatchObject({ status: 'invalid', new: { issue: { line: 2, column: 8 } } });
    expect(invalid).not.toHaveProperty('old');
  });

  it('refuses a document too large or too deep, before reading it', () => {
    expect(differ.compare('[]', `[${'1,'.repeat(JSON_LIMITS.maxBytes / 2)}1]`)).toEqual({
      status: 'invalid',
      new: { code: 'too-large' },
    });
    const deep = '['.repeat(JSON_LIMITS.maxDepth + 1) + ']'.repeat(JSON_LIMITS.maxDepth + 1);
    expect(differ.compare(deep, '[]')).toEqual({ status: 'invalid', old: { code: 'too-deep' } });
  });
});
