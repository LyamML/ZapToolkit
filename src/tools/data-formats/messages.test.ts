import { describe, expect, it } from 'vitest';

import type { Loss, LossKind } from '../../engines/data/model/Loss';
import { failureText, firstRaggedLine, lossLine, lossMessage, realLosses } from './messages';
import { texts } from './texts';

const KINDS: readonly LossKind[] = [
  'comments-dropped',
  'yaml-anchors-expanded',
  'yaml-multi-document',
  'yaml-custom-tag',
  'yaml-nonstring-key',
  'yaml-boolean-word',
  'xml-attributes',
  'xml-mixed-content',
  'xml-doctype',
  'xml-processing-instruction',
  'xml-name-sanitized',
  'toml-datetime-as-text',
  'toml-null-dropped',
  'non-finite-number',
  'type-guessed',
  'null-as-empty',
  'ragged-row',
  'duplicate-key',
  'formula-neutralized',
  'structure-flattened',
  'single-line-output',
  'number-too-large',
  'toml-key-order',
  'xml-array-item',
  'xml-empty-value',
];

function loss(kind: LossKind, extra: Partial<Loss> = {}): Loss {
  return { kind, count: 2, items: ['a', 'b'], where: ['3', '7'], ...extra };
}

describe('data format messages', () => {
  it.each(['en', 'fr'] as const)('words every loss kind in %s without raw leftovers', (locale) => {
    for (const kind of KINDS) {
      const text = lossMessage(
        loss(kind, { breakdown: { number: 2, boolean: 1, null: 1 } }),
        texts[locale],
      );
      expect(text.length, kind).toBeGreaterThan(8);
      expect(text, kind).not.toMatch(/undefined|\[object|NaN/);
    }
  });

  it('puts "Lost on the way" in front of real losses only', () => {
    const t = texts.en;
    expect(lossLine([loss('comments-dropped')], t).startsWith(t.losses.prefix)).toBe(true);
    expect(lossLine([loss('type-guessed')], t).startsWith(t.losses.prefix)).toBe(false);
  });

  it('tells a note from a loss: the YAML 1.2 words and guessed types are notes', () => {
    const t = texts.en;
    const line = lossLine(
      [loss('comments-dropped'), loss('yaml-boolean-word', { items: ['yes'] })],
      t,
    );
    expect(line.startsWith(t.losses.prefix)).toBe(true);
    expect(line).toContain(t.losses.notePrefix);
    const note = lossLine([loss('yaml-boolean-word', { items: ['yes'] })], t);
    expect(note.startsWith(t.losses.notePrefix)).toBe(true);
    expect(note).not.toContain(t.losses.prefix);
    expect(realLosses([loss('type-guessed'), loss('comments-dropped')])).toHaveLength(1);
  });

  it('keeps three messages and counts the others', () => {
    const many = (
      ['comments-dropped', 'xml-doctype', 'xml-attributes', 'duplicate-key', 'ragged-row'] as const
    ).map((kind) => loss(kind));
    expect(lossLine(many, texts.en)).toContain(texts.en.losses.others(2));
  });

  it('finds the first ragged line', () => {
    expect(firstRaggedLine([loss('ragged-row', { where: ['line 12', '14'] })])).toBe(12);
    expect(firstRaggedLine([loss('comments-dropped')])).toBeUndefined();
  });

  it('names the character TOML cannot write, and the others', () => {
    const notice = (unrepresentable: 'toml-character' | 'xml-character' | 'integer-range') => ({
      code: 'not-representable' as const,
      details: { path: 'a.b', unrepresentable, character: 'U+D800' },
    });
    for (const locale of ['en', 'fr'] as const) {
      expect(failureText(notice('toml-character'), texts[locale], locale, 'TOML')).toContain(
        'U+D800',
      );
      expect(failureText(notice('xml-character'), texts[locale], locale, 'XML')).toContain('XML');
      expect(failureText(notice('integer-range'), texts[locale], locale, 'TOML')).toContain('64');
    }
  });
});
