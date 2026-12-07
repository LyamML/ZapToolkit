import type { ReplaceEdit, TextEdit } from '../../engines/pdf/edit/EditPlan';
import type { EditorWord } from '../../engines/pdf/edit/PdfEditorDocument';
import type { TextLine } from '../../engines/pdf/content/TextLayout';
import {
  replaceOverflow,
  replacementAt,
  replaceRun,
  runAnchor,
  runExtent,
  runText,
} from './replaceText';

const PAGE = { x0: 0, y0: 0, x1: 595, y1: 842 };

function word(id: string, x0: number, width: number, extra: Partial<EditorWord> = {}): EditorWord {
  const y = extra.origin?.y ?? 702;
  return {
    id,
    glyphIds: [`${id}-g`],
    text: id,
    box: { x0, y0: y - 2, x1: x0 + width, y1: y + 8 },
    origin: { x: x0, y },
    angle: 0,
    size: 10,
    fontKey: 'F1',
    fill: [0, 0, 0],
    stream: 's',
    block: 0,
    lineId: 'l1',
    replaceable: true,
    ...extra,
  };
}

/** "Total due 1200 euros", drawn out of order, then a column far to the right. */
const TOTAL = word('Total', 50, 24);
const DUE = word('due', 77, 15);
const AMOUNT = word('1200', 95, 20, { fontKey: 'F2' });
const EUROS = word('euros', 118, 25, { fontKey: 'F2' });
const COLUMN = word('Paid', 400, 20, { fontKey: 'F2' });
const LINE = [DUE, TOTAL, AMOUNT, EUROS, COLUMN];

function ids(words: readonly EditorWord[]): string[] {
  return words.map((one) => one.id);
}

describe('replaceRun (D-062 § 1)', () => {
  it('takes the words of the line around the word clicked, in reading order', () => {
    const plain = [DUE, TOTAL, word('now', 95, 20)];
    expect(ids(replaceRun(plain, [DUE]))).toEqual(['Total', 'due', 'now']);
  });

  it('stops where the font changes, so a bold amount keeps its look', () => {
    expect(ids(replaceRun(LINE, [TOTAL]))).toEqual(['Total', 'due']);
    expect(ids(replaceRun(LINE, [EUROS]))).toEqual(['1200', 'euros']);
  });

  it('stops at a wide gap: a column of a table is not the same line', () => {
    expect(ids(replaceRun(LINE, [AMOUNT]))).not.toContain('Paid');
    expect(ids(replaceRun(LINE, [COLUMN]))).toEqual(['Paid']);
  });

  it('keeps every word of a search result, and the words already replaced out', () => {
    expect(ids(replaceRun(LINE, [DUE, AMOUNT]))).toEqual(['Total', 'due', '1200', 'euros']);
    expect(ids(replaceRun(LINE, [DUE], new Set(['Total'])))).toEqual(['due']);
  });

  it('leaves out the words of other lines and those Zap cannot write back', () => {
    const other = word('Other', 50, 20, { lineId: 'l2', origin: { x: 50, y: 600 } });
    const locked = word('locked', 96, 20, { replaceable: false });
    expect(ids(replaceRun([TOTAL, DUE, locked, other], [TOTAL]))).toEqual(['Total', 'due']);
    expect(replaceRun([TOTAL], [])).toEqual([]);
  });
});

describe('runText and runExtent', () => {
  it('joins the words with spaces and selects the words clicked', () => {
    expect(runText([TOTAL, DUE, AMOUNT], [DUE])).toEqual({
      text: 'Total due 1200',
      selection: { start: 6, end: 9 },
    });
    expect(runText([TOTAL, DUE], [])).toEqual({
      text: 'Total due',
      selection: { start: 0, end: 9 },
    });
  });

  it('measures the run along its baseline from its first word', () => {
    expect(runExtent([TOTAL, DUE])).toMatchObject({
      origin: TOTAL.origin,
      angle: 0,
      width: 42,
      box: { x0: 50, x1: 92 },
    });
  });
});

describe('runAnchor (D-062 § 3)', () => {
  const lines: TextLine[] = [
    { id: 'p1', wordIds: [], text: '', box: { x0: 72, y0: 598, x1: 523, y1: 608 } },
    { id: 'p2', wordIds: [], text: '', box: { x0: 72, y0: 584, x1: 523, y1: 594 } },
  ];

  it('anchors a centred title on its centre', () => {
    const title = word('Title', 247.5, 100, { lineId: 't' });
    expect(runAnchor([title], lines, PAGE)).toEqual({ align: 'centre', width: 100 });
  });

  it('anchors a line on the right margin on its right edge', () => {
    const date = word('Date', 463, 60, { lineId: 'd', origin: { x: 463, y: 800 } });
    expect(runAnchor([date], lines, PAGE)).toEqual({ align: 'right', width: 60 });
  });

  it('gives no anchor to a left-aligned line or a turned one', () => {
    const left = word('Body', 72, 100, { lineId: 'b', origin: { x: 72, y: 570 } });
    expect(runAnchor([left], lines, PAGE)).toBeUndefined();
    const turned = word('Turned', 247.5, 100, { lineId: 't', angle: Math.PI / 2 });
    expect(runAnchor([turned], lines, PAGE)).toBeUndefined();
    expect(runAnchor([], lines, PAGE)).toBeUndefined();
  });

  it('does not compare a line with itself', () => {
    const title = word('Title', 247.5, 100, { lineId: 'p1' });
    expect(runAnchor([title], [lines[0] as TextLine], PAGE)).toEqual({
      align: 'centre',
      width: 100,
    });
  });
});

describe('replacementAt (D-062 § 2)', () => {
  const replaced: ReplaceEdit = {
    kind: 'replace',
    id: 'r1',
    page: 0,
    glyphIds: ['Total-g', 'due-g'],
    text: 'Sum',
    origin: TOTAL.origin,
    angle: 0,
    style: { font: { kind: 'document', fontKey: 'F1' }, size: 10, colour: [0, 0, 0] },
  };
  const text: TextEdit = {
    kind: 'text',
    id: 't',
    page: 0,
    origin: { x: 0, y: 0 },
    text: 'x',
    style: replaced.style,
  };

  it('finds the replacement that already covers a word, on its page', () => {
    expect(replacementAt([text, replaced], 0, [DUE])?.id).toBe('r1');
    expect(replacementAt([replaced], 1, [DUE])).toBeUndefined();
    expect(replacementAt([text, replaced], 0, [AMOUNT])).toBeUndefined();
  });
});

describe('replaceOverflow (A4)', () => {
  it('says when the new text runs over a word of the line beside the run', () => {
    expect(replaceOverflow(LINE, [TOTAL, DUE], TOTAL.origin, 40, PAGE)).toBeUndefined();
    expect(replaceOverflow(LINE, [TOTAL, DUE], TOTAL.origin, 60, PAGE)).toBe('words');
    // A centred line that grows runs over the word before it too.
    expect(replaceOverflow(LINE, [AMOUNT, EUROS], { x: 85, y: 702 }, 30, PAGE)).toBe('words');
  });

  it('says when it runs past the edge of the page', () => {
    expect(replaceOverflow(LINE, [COLUMN], COLUMN.origin, 300, PAGE)).toBe('page');
    expect(replaceOverflow(LINE, [COLUMN], { x: -5, y: 702 }, 30, PAGE)).toBe('page');
    expect(replaceOverflow(LINE, [], COLUMN.origin, 300, PAGE)).toBeUndefined();
  });
});
