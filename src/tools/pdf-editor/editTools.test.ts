import type { AnnotationEdit, TextEdit } from '../../engines/pdf/edit/EditPlan';
import type { EditorWord } from '../../engines/pdf/edit/PdfEditorDocument';
import {
  boundsOf,
  defaultFont,
  dragRect,
  editAt,
  fontOfValue,
  fontValue,
  isFilled,
  lineOf,
  moveEdit,
  quadsUnder,
  screenFont,
  wordAt,
} from './editTools';

function word(id: string, x0: number, lineId: string, y0 = 100): EditorWord {
  return {
    id,
    glyphIds: [`${id}-g`],
    text: id,
    box: { x0, y0, x1: x0 + 20, y1: y0 + 10 },
    origin: { x: x0, y: y0 + 2 },
    angle: 0,
    size: 10,
    fontKey: 'F1',
    fill: [0, 0, 0],
    stream: 's',
    block: 0,
    lineId,
    replaceable: true,
  };
}

const WORDS = [word('a', 0, 'l1'), word('b', 30, 'l1'), word('c', 0, 'l2', 80)];

const TEXT: TextEdit = {
  kind: 'text',
  id: 't',
  page: 0,
  origin: { x: 10, y: 10 },
  text: 'Hi',
  style: {
    font: { kind: 'zap', family: 'sans', bold: false, italic: false },
    size: 10,
    colour: [0, 0, 0],
  },
};

const INK: AnnotationEdit = {
  kind: 'annotation',
  id: 'i',
  page: 0,
  type: 'ink',
  rect: { x0: 0, y0: 0, x1: 10, y1: 10 },
  paths: [[{ x: 1, y: 1 }]],
  quads: [{ x0: 0, y0: 0, x1: 1, y1: 1 }],
  colour: [0, 0, 0],
  opacity: 1,
  width: 1,
};

describe('edit tools', () => {
  it('finds the word under a point and the words of its line', () => {
    expect(wordAt(WORDS, { x: 35, y: 105 })?.id).toBe('b');
    expect(wordAt(WORDS, { x: 200, y: 105 })).toBeUndefined();
    expect(lineOf(WORDS, WORDS[0] as EditorWord).map((one) => one.id)).toEqual(['a', 'b']);
  });

  it('picks the edit drawn last under a point, on its page only', () => {
    const other = { ...TEXT, id: 'u' };
    expect(editAt([TEXT, other], 0, { x: 11, y: 11 }, [])?.id).toBe('u');
    expect(editAt([TEXT], 1, { x: 11, y: 11 }, [])).toBeUndefined();
  });

  it('frames a replaced text with the old words and the new text', () => {
    const box = boundsOf(
      {
        kind: 'replace',
        id: 'r',
        page: 0,
        glyphIds: ['a-g'],
        text: 'x',
        origin: { x: 0, y: 102 },
        angle: 0,
        style: TEXT.style,
      },
      WORDS,
    );
    expect(box).toMatchObject({ x0: 0, x1: 20 });
  });

  it('moves every point of an edit, but never a replaced text', () => {
    expect(moveEdit(TEXT, 5, -5)).toMatchObject({ origin: { x: 15, y: 5 } });
    expect(moveEdit(INK, 1, 1)).toMatchObject({
      rect: { x0: 1, y0: 1 },
      paths: [[{ x: 2, y: 2 }]],
      quads: [{ x0: 1, y0: 1 }],
    });
  });

  it('gives one box per line under a drag (A12)', () => {
    expect(quadsUnder(WORDS, { x0: 0, y0: 95, x1: 60, y1: 105 })).toEqual([
      { x0: 0, y0: 100, x1: 50, y1: 110 },
    ]);
  });

  it('keeps a click a small shape', () => {
    expect(dragRect({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x0: 5, y0: 5, x1: 9, y1: 9 });
  });

  it('starts a new text in a reusable font of the document, else in Sans (A5)', () => {
    expect(defaultFont([])).toMatchObject({ kind: 'zap', family: 'sans' });
    expect(
      defaultFont([
        {
          key: 'F9',
          name: 'X',
          subset: false,
          status: 'licence',
          family: 'serif',
          bold: false,
          italic: false,
        },
        {
          key: 'F1',
          name: 'Y',
          subset: true,
          status: 'reusable',
          family: 'serif',
          bold: true,
          italic: false,
        },
      ]),
    ).toEqual({ kind: 'document', fontKey: 'F1' });
  });

  it('shows a font on screen in its closest family', () => {
    const fonts = [
      {
        key: 'F1',
        name: 'Y',
        subset: true,
        status: 'reusable' as const,
        family: 'mono' as const,
        bold: true,
        italic: false,
      },
    ];
    expect(screenFont({ kind: 'document', fontKey: 'F1' }, fonts)).toMatchObject({ bold: true });
    expect(screenFont({ kind: 'document', fontKey: 'F0' }, fonts).bold).toBe(false);
  });

  it('turns a font into a value of the list and back', () => {
    expect(fontOfValue(fontValue({ kind: 'document', fontKey: 'F1' }), false, false)).toEqual({
      kind: 'document',
      fontKey: 'F1',
    });
    expect(fontOfValue('zap:mono', true, false)).toEqual({
      kind: 'zap',
      family: 'mono',
      bold: true,
      italic: false,
    });
    expect(fontOfValue('zap:other', false, false)).toMatchObject({ family: 'sans' });
  });

  it('knows when a field is filled', () => {
    expect([
      isFilled(''),
      isFilled('a'),
      isFilled(true),
      isFilled(false),
      isFilled([]),
      isFilled(['x']),
    ]).toEqual([false, true, true, false, false, true]);
  });
});
