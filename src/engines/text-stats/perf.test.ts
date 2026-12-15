import { describe, expect, it } from 'vitest';

import { TextStats } from './TextStats';

describe('a megabyte of text', () => {
  it('is read in a few seconds', () => {
    const paragraph =
      "L'été dernier, nous sommes partis au bord de la mer avec les enfants. Il faisait beau, " +
      'et le vent était doux. The quick brown fox jumps over the lazy dog, again and again!\n\n';
    const text = paragraph.repeat(Math.ceil(1_000_000 / paragraph.length));
    const started = performance.now();
    const result = new TextStats().analyse(text, 'fr');
    const elapsed = performance.now() - started;
    console.info(`1 MB analysed in ${elapsed.toFixed(0)} ms`);
    expect(result.counts.words).toBeGreaterThan(150_000);
    expect(elapsed).toBeLessThan(8000);
  });
});
