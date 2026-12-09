import type { TextLine, TextWord } from '../content/TextLayout';
import { RedactError } from './RedactError';
import { HIT_MARGIN, MAX_HITS, searchPages, type SearchablePage } from './TextSearch';

/** A page of lines; each word is 10 pt wide per character, lines 20 pt apart. */
function page(...lines: string[]): SearchablePage {
  const words: TextWord[] = [];
  const textLines: TextLine[] = [];
  lines.forEach((line, lineIndex) => {
    const y = 700 - lineIndex * 20;
    const lineId = `l${String(lineIndex)}`;
    const ids: string[] = [];
    let x = 50;
    for (const text of line.split(' ')) {
      const id = `${lineId}w${String(ids.length)}`;
      const box = { x0: x, y0: y, x1: x + text.length * 10, y1: y + 12 };
      words.push({
        id,
        glyphIds: [],
        text,
        box,
        origin: { x, y },
        angle: 0,
        size: 12,
        fontKey: 'F',
        fill: [0, 0, 0],
        stream: '',
        block: lineIndex,
        lineId,
      });
      ids.push(id);
      x = box.x1 + 5;
    }
    textLines.push({
      id: lineId,
      wordIds: ids,
      text: line,
      box: { x0: 0, y0: y, x1: x, y1: y + 12 },
    });
  });
  return { words, lines: textLines };
}

const loose = { matchCase: false };

describe('searchPages', () => {
  it('finds a word whatever its case and accents (A1)', () => {
    const hits = searchPages([page('Madame Hélène MOREAU')], 'helene moreau', loose);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.match).toBe('Hélène MOREAU');
    expect(hits[0]?.page).toBe(0);
  });

  it('respects the case when asked', () => {
    expect(searchPages([page('MOREAU Moreau')], 'Moreau', { matchCase: true })).toHaveLength(1);
  });

  it('reads no-break spaces as plain ones', () => {
    expect(searchPages([page('Total 1\u00a0200,00 €')], '1 200,00', loose)).toHaveLength(1);
  });

  it('covers whole words, with a margin of 1 pt', () => {
    const [hit] = searchPages([page('M.Moreau, avocat')], 'moreau', loose);
    expect(hit?.rects).toEqual([
      { x0: 50 - HIT_MARGIN, y0: 700 - HIT_MARGIN, x1: 140 + HIT_MARGIN, y1: 712 + HIT_MARGIN },
    ]);
  });

  it('finds a word cut by a hyphen at the end of a line, one box per line', () => {
    const hits = searchPages([page('Signé par Mo-', 'reau le 3 mars')], 'moreau', loose);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.rects).toHaveLength(2);
  });

  it('keeps a hyphen followed by a capital: two words, not one', () => {
    expect(searchPages([page('Jean-', 'Pierre')], 'jeanpierre', loose)).toHaveLength(0);
  });

  it('finds a phrase running from one line to the next', () => {
    expect(searchPages([page('chez Jean', 'Moreau')], 'jean moreau', loose)).toHaveLength(1);
  });

  it('gives a little context, cut at a word', () => {
    const [hit] = searchPages(
      [
        page(
          'Le présent contrat est conclu entre la société et Monsieur Jean Moreau, né le 3 mars 1980 à Lyon dans le Rhône',
        ),
      ],
      'moreau',
      loose,
    );
    expect(hit?.before.startsWith('…')).toBe(true);
    expect(hit?.before.endsWith('Jean ')).toBe(true);
    expect(hit?.after.startsWith(', né')).toBe(true);
    expect(hit?.after.endsWith('…')).toBe(true);
  });

  it('gives the context whole when the page is short', () => {
    const [hit] = searchPages([page('Jean Moreau')], 'moreau', loose);
    expect(hit?.before).toBe('Jean ');
    expect(hit?.after).toBe('');
  });

  it('lists every occurrence, on every page, with distinct ids', () => {
    const hits = searchPages(
      [page('Moreau et Moreau'), page('rien'), page('MOREAU')],
      'moreau',
      loose,
    );
    expect(hits.map((hit) => hit.page)).toEqual([0, 0, 2]);
    expect(new Set(hits.map((hit) => hit.id)).size).toBe(3);
  });

  it('finds nothing for an empty search', () => {
    expect(searchPages([page('Moreau')], '  ', loose)).toEqual([]);
  });

  it('stops after the most hits a list can show', () => {
    const many = page(...Array.from({ length: MAX_HITS + 5 }, () => 'ab'));
    expect(searchPages([many, page('ab')], 'ab', loose)).toHaveLength(MAX_HITS);
  });

  it('refuses a search longer than 200 characters', () => {
    expect(() => searchPages([page('a')], 'a'.repeat(201), loose)).toThrow(RedactError);
  });
});
