import { repairJson } from './JsonRepair';
import { timeLimit } from '../../test-timing';

describe('repairJson', () => {
  it('replaces single quotes and lists the change with its line', () => {
    const result = repairJson("{\n  \"aliases\": ['wifi-qr', 'vcard-qr']\n}");

    expect(result?.text).toBe('{\n  "aliases": ["wifi-qr", "vcard-qr"]\n}');
    expect(result?.changes).toEqual([{ kind: 'single-quotes', count: 2, lines: [2] }]);
  });

  it('escapes double quotes and unescapes single ones inside single quotes', () => {
    expect(repairJson(String.raw`['say "hi"', 'it\'s']`)?.text).toBe(
      String.raw`["say \"hi\"", "it's"]`,
    );
  });

  it('corrects every known fault at once', () => {
    const text = [
      '{',
      '  // a comment',
      '  name: “Zap”,',
      "  'list': [1, 2,],",
      '  /* block */ "n": NaN,',
      '  "i": -Infinity,',
      '  "u": undefined,',
      '  "e": 1e5,',
      '}',
    ].join('\n');

    const result = repairJson(text);

    expect(result?.text).toBe(
      [
        '{',
        '  ',
        '  "name": "Zap",',
        '  "list": [1, 2],',
        '   "n": null,',
        '  "i": null,',
        '  "u": null,',
        '  "e": 1e5',
        '}',
      ].join('\n'),
    );
    expect(result?.changes).toEqual([
      { kind: 'comment', count: 2, lines: [2, 5] },
      { kind: 'unquoted-key', count: 1, lines: [3] },
      { kind: 'smart-quotes', count: 1, lines: [3] },
      { kind: 'single-quotes', count: 1, lines: [4] },
      { kind: 'trailing-comma', count: 2, lines: [4, 8] },
      { kind: 'literal', count: 3, lines: [5, 6, 7] },
    ]);
  });

  it('keeps commas followed by a comment and a closing bracket out', () => {
    expect(repairJson('[1, // last\n]')?.text).toBe('[1 \n]');
  });

  it('does not guess: an unknown word, a missing comma or an open quote', () => {
    expect(repairJson('{"a": maybe}')).toBeUndefined();
    expect(repairJson('{"a": 1 "b": 2}')).toBeUndefined();
    expect(repairJson("{'a: 1}")).toBeUndefined();
    expect(repairJson('{"a": 1 /* open')).toBeUndefined();
  });

  it('mixes repairable and unrepairable faults: no repair', () => {
    expect(repairJson("{'a': 1,, }")).toBeUndefined();
  });

  it('has nothing to repair in a valid text', () => {
    expect(repairJson('{"a": [true, false, null, -1.5e-3]}')).toBeUndefined();
  });

  it('repairs 80 000 single-quoted strings quickly', () => {
    const text = `[${Array.from({ length: 80_000 }, () => "'a'").join(', ')}]`;
    const start = performance.now();
    const result = repairJson(text);

    expect(result?.changes[0]?.count).toBe(80_000);
    expect(performance.now() - start).toBeLessThan(timeLimit(1_500));
  });

  it('gives up instead of throwing when the repaired text is too deep', () => {
    expect(repairJson(`${'['.repeat(600)}'a'${']'.repeat(600)}`)).toBeUndefined();
  });
});
