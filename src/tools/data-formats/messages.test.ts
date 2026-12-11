import { describe, expect, it } from 'vitest';

import type { Loss, LossKind } from '../../engines/data/model/Loss';
import { firstRaggedLine, lossLine, lossMessage } from './messages';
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
});
