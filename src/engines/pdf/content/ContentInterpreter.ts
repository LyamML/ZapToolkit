import type { DecodedCode } from '../fonts/PdfFont';
import { ContentBudget } from './ContentBudget';
import { numberOf, type ContentOperand, type ContentOperation } from './ContentOperand';
import {
  apply,
  IDENTITY,
  multiply,
  transformRect,
  type Matrix,
  type Point,
  type Rect,
} from './Geometry';
import { childPath } from './StreamPath';

/** What the interpreter needs of a font: how to read codes, and the height of its glyphs. */
export interface GlyphDecoder {
  readonly key: string;
  readonly ascent: number;
  readonly descent: number;
  /**
   * The glyph boxes can be trusted (widths known, horizontal, plain matrix). When not, a
   * whiteout takes out the whole text operator its zone comes near (spec § 4.4).
   */
  readonly reliable?: boolean;
  /** Vertical writing (`Identity-V`): glyphs go down the page, not across it. */
  readonly vertical?: boolean;
  decode(bytes: Uint8Array): DecodedCode[];
}

export type XObjectEntry =
  | { readonly kind: 'image'; readonly key: string }
  | {
      readonly kind: 'form';
      readonly key: string;
      readonly operations: readonly ContentOperation[];
      readonly matrix: Matrix;
      readonly resources: ContentResources;
    };

/** The resources a content stream refers to by name. */
export interface ContentResources {
  font(name: string): GlyphDecoder | undefined;
  xObject(name: string): XObjectEntry | undefined;
}

export type Rgb = readonly [number, number, number];

/** A glyph drawn on the page, and where its bytes are in the content. */
export interface PlacedGlyph {
  /** Unique within the page: stream, operation, string and byte offset. */
  readonly id: string;
  /** XObject names from the page content down to the stream: `''` for the page itself. */
  readonly stream: string;
  readonly op: number;
  /** Index of the string in a `TJ` array; 0 for the other operators. */
  readonly item: number;
  readonly start: number;
  readonly end: number;
  readonly code: number;
  readonly text: string;
  readonly box: Rect;
  /** Start of the glyph on its baseline, in page space. */
  readonly origin: Point;
  /** Direction of the baseline, in radians. */
  readonly angle: number;
  readonly fontKey: string;
  /** Name of the font in the resources of its stream. */
  readonly fontResource: string;
  /** Height of the text on the page (`Tf` size × text matrix × CTM). */
  readonly size: number;
  /** A `TJ` number that moves the text position as far as this glyph did. */
  readonly tjAdjust: number;
  /** `BT … ET` block, counted over the whole page. */
  readonly block: number;
  readonly fill: Rgb;
  /** Rendering mode 3 or 7: invisible text, as OCR layers write it. */
  readonly invisible: boolean;
  /** False when the box is a guess (see `GlyphDecoder.reliable`). */
  readonly reliable: boolean;
  readonly vertical: boolean;
  /** Marked-content operators (`BDC`) around the glyph, as `stream#operation`, outermost first. */
  readonly marks: readonly string[];
}

export interface PlacedImage {
  readonly stream: string;
  readonly op: number;
  /** XObject name; `undefined` for an inline image. */
  readonly name: string | undefined;
  readonly key: string | undefined;
  readonly box: Rect;
  /** Image space (unit square) to page space. */
  readonly matrix: Matrix;
}

export interface ContentScan {
  readonly glyphs: readonly PlacedGlyph[];
  readonly images: readonly PlacedImage[];
  /** The operations of each stream, by stream path, as the scan read them. */
  readonly streams: ReadonlyMap<string, readonly ContentOperation[]>;
  /** Form XObjects too deep were not read (more than `MAX_DEPTH`). */
  readonly truncated: boolean;
}

/** Form XObjects nested deeper than this are not read (spec, E7). */
export const MAX_DEPTH = 8;

interface TextState {
  charSpacing: number;
  wordSpacing: number;
  scale: number;
  leading: number;
  font: GlyphDecoder | undefined;
  fontResource: string;
  fontSize: number;
  rise: number;
  render: number;
  fill: Rgb;
}

interface GraphicsState {
  ctm: Matrix;
  text: TextState;
}

function cmykToRgb(c: number, m: number, y: number, k: number): Rgb {
  return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
}

function colourOf(operands: readonly ContentOperand[]): Rgb | undefined {
  const values = operands.map(numberOf).filter((value): value is number => value !== undefined);
  if (values.length === 1) {
    const gray = values[0] ?? 0;
    return [gray, gray, gray];
  }
  if (values.length === 3) {
    return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0];
  }
  if (values.length === 4) {
    return cmykToRgb(values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 0);
  }
  return undefined;
}

function matrixOf(operands: readonly ContentOperand[]): Matrix {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = operands.map(
    (operand) => numberOf(operand) ?? 0,
  );
  return [a, b, c, d, e, f];
}

/**
 * Walks a page's content like a PDF reader (ISO 32000-1, § 8 and § 9), without drawing:
 * keeps the graphics and text state, and records where each glyph and each image lands on the
 * page, with the place of its bytes in the stream. Form XObjects are read up to `MAX_DEPTH`.
 * Iterative over operations; recursion only through XObjects, which is bounded.
 */
export class ContentInterpreter {
  private readonly glyphs: PlacedGlyph[] = [];
  private readonly images: PlacedImage[] = [];
  private readonly streams = new Map<string, readonly ContentOperation[]>();
  private truncated = false;
  private block = 0;

  private constructor(private readonly budget: ContentBudget) {}

  static scan(
    operations: readonly ContentOperation[],
    resources: ContentResources,
    budget: ContentBudget = new ContentBudget(),
  ): ContentScan {
    const interpreter = new ContentInterpreter(budget);
    interpreter.run('', operations, resources, IDENTITY, 0, new Set(), []);
    return {
      glyphs: interpreter.glyphs,
      images: interpreter.images,
      streams: interpreter.streams,
      truncated: interpreter.truncated,
    };
  }

  private run(
    stream: string,
    operations: readonly ContentOperation[],
    resources: ContentResources,
    base: Matrix,
    depth: number,
    open: ReadonlySet<string>,
    outerMarks: readonly string[],
  ): void {
    this.budget.spendOperations(operations.length);
    this.streams.set(stream, operations);
    // Marked content opened in this stream; `undefined` for a `BMC`, which has no properties.
    const marks: (string | undefined)[] = [];
    const markList = (): string[] => [
      ...outerMarks,
      ...marks.filter((mark): mark is string => mark !== undefined),
    ];
    const stack: GraphicsState[] = [];
    let state: GraphicsState = {
      ctm: base,
      text: {
        charSpacing: 0,
        wordSpacing: 0,
        scale: 1,
        leading: 0,
        font: undefined,
        fontResource: '',
        fontSize: 0,
        rise: 0,
        render: 0,
        fill: [0, 0, 0],
      },
    };
    let textMatrix: Matrix = IDENTITY;
    let lineMatrix: Matrix = IDENTITY;

    const nextLine = (tx: number, ty: number): void => {
      lineMatrix = multiply([1, 0, 0, 1, tx, ty], lineMatrix);
      textMatrix = lineMatrix;
    };
    const show = (index: number, operand: ContentOperand | undefined): void => {
      if (operand?.kind === 'string') {
        textMatrix = this.showString(
          stream,
          index,
          0,
          operand.bytes,
          state,
          textMatrix,
          markList(),
        );
      } else if (operand?.kind === 'array') {
        operand.items.forEach((item, itemIndex) => {
          if (item.kind === 'string') {
            textMatrix = this.showString(
              stream,
              index,
              itemIndex,
              item.bytes,
              state,
              textMatrix,
              markList(),
            );
          } else if (item.kind === 'number') {
            const shift = (-item.value / 1000) * state.text.fontSize;
            textMatrix = multiply(
              state.text.font?.vertical === true
                ? [1, 0, 0, 1, 0, shift]
                : [1, 0, 0, 1, shift * state.text.scale, 0],
              textMatrix,
            );
          }
        });
      }
    };

    operations.forEach((operation, index) => {
      const operands = operation.operands;
      const n = (at: number): number => numberOf(operands[at]) ?? 0;
      switch (operation.operator) {
        case 'q':
          stack.push({ ctm: state.ctm, text: { ...state.text } });
          break;
        case 'Q':
          state = stack.pop() ?? state;
          break;
        case 'cm':
          state = { ...state, ctm: multiply(matrixOf(operands), state.ctm) };
          break;
        case 'BT':
          this.block += 1;
          textMatrix = IDENTITY;
          lineMatrix = IDENTITY;
          break;
        case 'Tf': {
          const fontName = operands[0]?.kind === 'name' ? operands[0].value : '';
          state.text.font = resources.font(fontName);
          state.text.fontResource = fontName;
          state.text.fontSize = n(1);
          break;
        }
        case 'Tc':
          state.text.charSpacing = n(0);
          break;
        case 'Tw':
          state.text.wordSpacing = n(0);
          break;
        case 'Tz':
          state.text.scale = n(0) / 100;
          break;
        case 'TL':
          state.text.leading = n(0);
          break;
        case 'Ts':
          state.text.rise = n(0);
          break;
        case 'Tr':
          state.text.render = n(0);
          break;
        case 'Td':
          nextLine(n(0), n(1));
          break;
        case 'TD':
          state.text.leading = -n(1);
          nextLine(n(0), n(1));
          break;
        case 'Tm':
          lineMatrix = matrixOf(operands);
          textMatrix = lineMatrix;
          break;
        case 'T*':
          nextLine(0, -state.text.leading);
          break;
        case 'Tj':
          show(index, operands[0]);
          break;
        case 'TJ':
          show(index, operands[0]);
          break;
        case "'":
          nextLine(0, -state.text.leading);
          show(index, operands[0]);
          break;
        case '"':
          state.text.wordSpacing = n(0);
          state.text.charSpacing = n(1);
          nextLine(0, -state.text.leading);
          show(index, operands[2]);
          break;
        case 'g':
        case 'rg':
        case 'k':
        case 'sc':
        case 'scn':
          state.text.fill = colourOf(operands) ?? state.text.fill;
          break;
        case 'cs':
          state.text.fill = [0, 0, 0];
          break;
        case 'BI':
          this.images.push({
            stream,
            op: index,
            name: undefined,
            key: undefined,
            box: transformRect(state.ctm, { x0: 0, y0: 0, x1: 1, y1: 1 }),
            matrix: state.ctm,
          });
          break;
        case 'BDC':
          marks.push(`${stream}#${String(index)}`);
          break;
        case 'BMC':
          marks.push(undefined);
          break;
        case 'EMC':
          marks.pop();
          break;
        case 'Do':
          this.paintXObject(
            { stream, index, operand: operands[0], resources, ctm: state.ctm },
            depth,
            open,
            markList(),
          );
          break;
        default:
          break;
      }
    });
  }

  private paintXObject(
    call: {
      readonly stream: string;
      readonly index: number;
      readonly operand: ContentOperand | undefined;
      readonly resources: ContentResources;
      readonly ctm: Matrix;
    },
    depth: number,
    open: ReadonlySet<string>,
    marks: readonly string[],
  ): void {
    const { stream, index, operand, resources, ctm } = call;
    if (operand?.kind !== 'name') {
      return;
    }
    const entry = resources.xObject(operand.value);
    if (entry === undefined) {
      return;
    }
    if (entry.kind === 'image') {
      this.images.push({
        stream,
        op: index,
        name: operand.value,
        key: entry.key,
        box: transformRect(ctm, { x0: 0, y0: 0, x1: 1, y1: 1 }),
        matrix: ctm,
      });
      return;
    }
    if (depth + 1 > MAX_DEPTH || open.has(entry.key)) {
      this.truncated = true;
      return;
    }
    this.run(
      childPath(stream, operand.value, index),
      entry.operations,
      entry.resources,
      multiply(entry.matrix, ctm),
      depth + 1,
      new Set([...open, entry.key]),
      marks,
    );
  }

  private showString(
    stream: string,
    op: number,
    item: number,
    bytes: Uint8Array,
    state: GraphicsState,
    start: Matrix,
    marks: readonly string[],
  ): Matrix {
    const text = state.text;
    const font = text.font;
    if (font === undefined) {
      return start;
    }
    let textMatrix = start;
    const size = text.fontSize;
    const vertical = font.vertical === true;
    for (const code of font.decode(bytes)) {
      this.budget.spendGlyph();
      // Vertical writing (ISO 32000-1, § 9.7.4.3): one em down per glyph by default.
      const advance = vertical
        ? size + text.charSpacing
        : (code.width / 1000) * size + text.charSpacing + (code.wordSpace ? text.wordSpacing : 0);
      const rendering = multiply(
        [size * text.scale, 0, 0, size, 0, text.rise],
        multiply(textMatrix, state.ctm),
      );
      const glyphBox = vertical
        ? { x0: -0.5, y0: -1, x1: 0.5, y1: 0 }
        : { x0: 0, y0: font.descent / 1000, x1: code.width / 1000, y1: font.ascent / 1000 };
      const origin = apply(rendering, 0, 0);
      const along = apply(rendering, 1, 0);
      const up = apply(rendering, 0, 1);
      this.glyphs.push({
        id: `${stream}|${String(op)}|${String(item)}|${String(code.start)}`,
        stream,
        op,
        item,
        start: code.start,
        end: code.end,
        code: code.code,
        text: code.text,
        box: transformRect(rendering, glyphBox),
        origin,
        angle: Math.atan2(along.y - origin.y, along.x - origin.x),
        fontKey: font.key,
        fontResource: text.fontResource,
        size: Math.hypot(up.x - origin.x, up.y - origin.y),
        tjAdjust: size === 0 ? 0 : ((vertical ? advance : -advance) * 1000) / size,
        block: this.block,
        fill: text.fill,
        invisible: text.render === 3 || text.render === 7,
        reliable: font.reliable !== false && !vertical,
        vertical,
        marks,
      });
      textMatrix = multiply(
        vertical ? [1, 0, 0, 1, 0, -advance] : [1, 0, 0, 1, advance * text.scale, 0],
        textMatrix,
      );
    }
    return textMatrix;
  }
}
