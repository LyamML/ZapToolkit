import {
  annotationAtCentre,
  areaHighlight,
  centreOf,
  HIGHLIGHT_BAND,
  imageAt,
  inkAnnotation,
  markAnnotation,
  noteAt,
  shapeAnnotation,
  SIGNATURE_WIDTH,
  textOriginAt,
  whiteoutEdit,
} from './editFactory';
import type { AnnotateSettings, PendingImage } from './editorTypes';

const FRAME = { width: 600, height: 800 };
const SETTINGS: AnnotateSettings = {
  tool: 'highlight',
  shape: 'square',
  colour: '#ffd500',
  opacity: 0.5,
  width: 2,
};
const IMAGE: PendingImage = {
  name: 'cachet.png',
  format: 'png',
  bytes: new Uint8Array([1]),
  width: 600,
  height: 300,
  signature: false,
};

describe('editFactory', () => {
  it('centres an image on the point, at most 40 % of the page wide', () => {
    const edit = imageAt(IMAGE, FRAME, 1, { x: 300, y: 400 });
    expect(edit.rect).toEqual({ x0: 180, y0: 340, x1: 420, y1: 460 });
    expect(edit).toMatchObject({ page: 1, rotation: 0, opacity: 1, signature: false });
    const signature = imageAt({ ...IMAGE, signature: true }, FRAME, 0, centreOf(FRAME));
    expect(signature.rect.x1 - signature.rect.x0).toBe(SIGNATURE_WIDTH);
  });

  it('places a comment from its top-left corner', () => {
    expect(noteAt(0, { x: 10, y: 50 }, '#ffd500')).toMatchObject({
      type: 'note',
      rect: { x0: 10, y0: 30, x1: 30, y1: 50 },
      colour: [1, 213 / 255, 0],
    });
  });

  it('highlights the area dragged anywhere on the page, words or not', () => {
    const edit = areaHighlight(SETTINGS, 0, { x: 100, y: 300 }, { x: 40, y: 260 });
    expect(edit).toMatchObject({
      type: 'highlight',
      rect: { x0: 40, y0: 260, x1: 100, y1: 300 },
      quads: [{ x0: 40, y0: 260, x1: 100, y1: 300 }],
    });
  });

  it('turns a flat swipe into a band one line high, and a slip into nothing', () => {
    expect(areaHighlight(SETTINGS, 0, { x: 40, y: 300 }, { x: 200, y: 301 })?.rect).toEqual({
      x0: 40,
      y0: 300.5 - HIGHLIGHT_BAND / 2,
      x1: 200,
      y1: 300.5 + HIGHLIGHT_BAND / 2,
    });
    expect(areaHighlight(SETTINGS, 0, { x: 40, y: 300 }, { x: 41, y: 340 })).toBeUndefined();
    expect(
      areaHighlight({ ...SETTINGS, tool: 'strike' }, 0, { x: 0, y: 0 }, { x: 50, y: 50 }),
    ).toBeUndefined();
  });

  it('marks the boxes of words, and nothing without them', () => {
    const quads = [
      { x0: 0, y0: 0, x1: 10, y1: 10 },
      { x0: 0, y0: 20, x1: 30, y1: 30 },
    ];
    expect(markAnnotation(SETTINGS, 0, quads)).toMatchObject({
      type: 'highlight',
      rect: { x0: 0, y0: 0, x1: 30, y1: 30 },
      quads,
    });
    expect(markAnnotation(SETTINGS, 0, [])).toBeUndefined();
    expect(markAnnotation({ ...SETTINGS, tool: 'ink' }, 0, quads)).toBeUndefined();
  });

  it('draws shapes and lines, and ignores a slip of the hand', () => {
    const square = { ...SETTINGS, tool: 'shape', shape: 'square' } as const;
    expect(shapeAnnotation(square, 0, { x: 50, y: 50 }, { x: 10, y: 20 })?.rect).toEqual({
      x0: 10,
      y0: 20,
      x1: 50,
      y1: 50,
    });
    expect(shapeAnnotation(square, 0, { x: 0, y: 0 }, { x: 1, y: 40 })).toBeUndefined();
    const arrow = { ...square, shape: 'arrow' } as const;
    expect(shapeAnnotation(arrow, 0, { x: 0, y: 0 }, { x: 100, y: 0 })).toMatchObject({
      type: 'arrow',
      rect: { x0: -6, y0: -6, x1: 106, y1: 6 },
      paths: [
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
      ],
    });
    expect(shapeAnnotation(arrow, 0, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeUndefined();
  });

  it('keeps a pen stroke of two points or more', () => {
    expect(inkAnnotation(SETTINGS, 0, [{ x: 0, y: 0 }])).toBeUndefined();
    expect(
      inkAnnotation(SETTINGS, 0, [
        { x: 0, y: 0 },
        { x: 10, y: 5 },
      ])?.rect,
    ).toEqual({ x0: -2, y0: -2, x1: 12, y1: 7 });
  });

  it('keeps a whiteout area big enough to cover something', () => {
    expect(whiteoutEdit(0, { x0: 0, y0: 0, x1: 2, y1: 40 }, [1, 1, 1])).toBeUndefined();
    expect(whiteoutEdit(0, { x0: 0, y0: 0, x1: 20, y1: 40 }, [1, 1, 1])).toMatchObject({
      kind: 'whiteout',
      colour: [1, 1, 1],
    });
  });

  it('places every annotation in the middle of the page from the keyboard', () => {
    const word = { x0: 10, y0: 10, x1: 40, y1: 20 };
    const underline = { ...SETTINGS, tool: 'underline' } as const;
    expect(annotationAtCentre(underline, 0, FRAME, word)?.quads).toEqual([word]);
    expect(annotationAtCentre(underline, 0, FRAME, undefined)).toBeUndefined();
    // The free highlighter takes no word: a band, ready to be moved with the arrows.
    expect(annotationAtCentre(SETTINGS, 0, FRAME, undefined)?.quads).toEqual([
      { x0: 240, y0: 400 - HIGHLIGHT_BAND / 2, x1: 360, y1: 400 + HIGHLIGHT_BAND / 2 },
    ]);
    expect(annotationAtCentre({ ...SETTINGS, tool: 'note' }, 0, FRAME, undefined)?.rect).toEqual({
      x0: 290,
      y0: 390,
      x1: 310,
      y1: 410,
    });
    expect(annotationAtCentre({ ...SETTINGS, tool: 'ink' }, 0, FRAME, undefined)?.type).toBe('ink');
    expect(
      annotationAtCentre({ ...SETTINGS, tool: 'shape', shape: 'circle' }, 0, FRAME, undefined)
        ?.rect,
    ).toEqual({ x0: 240, y0: 370, x1: 360, y1: 430 });
    expect(
      annotationAtCentre({ ...SETTINGS, tool: 'shape', shape: 'line' }, 0, FRAME, undefined)?.paths,
    ).toEqual([
      [
        { x: 240, y: 400 },
        { x: 360, y: 400 },
      ],
    ]);
  });

  it('starts a new text just under the point', () => {
    const style = {
      font: { kind: 'document', fontKey: 'F' },
      size: 10,
      colour: [0, 0, 0],
    } as const;
    expect(textOriginAt({ x: 5, y: 100 }, style)).toEqual({ x: 5, y: 92 });
  });
});
