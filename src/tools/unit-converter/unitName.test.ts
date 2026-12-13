import { describe, expect, it } from 'vitest';

import { inSentence } from './unitName';

describe('inSentence', () => {
  it.each([
    ['Mile', 'mile'],
    ['Degree Celsius', 'degree Celsius'],
    ['Fluid ounce (US)', 'fluid ounce (US)'],
    ['CSS pixel (96 dpi)', 'CSS pixel (96 dpi)'],
    ['PostScript point (1/72 in)', 'PostScript point (1/72 in)'],
    ['British thermal unit', 'British thermal unit'],
    ['BTU', 'BTU'],
    ['Livre-force par pouce carré', 'livre-force par pouce carré'],
  ])('writes %j as %j inside a sentence', (name, expected) => {
    expect(inSentence(name)).toBe(expected);
  });
});
