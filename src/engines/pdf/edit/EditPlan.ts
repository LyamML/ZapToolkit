import type { Point, Rect } from '../content/Geometry';
import type { ZapFamily } from '../fonts/FontChooser';
import type { LineAnchor } from './LineAlignment';

/** A colour, each channel from 0 to 1. */
export type Colour = readonly [number, number, number];

/** The font a text is written with: one of the document (by key) or one of Zap. */
export type FontSelection =
  | { readonly kind: 'document'; readonly fontKey: string }
  | {
      readonly kind: 'zap';
      readonly family: ZapFamily;
      readonly bold: boolean;
      readonly italic: boolean;
    };

export interface TextStyle {
  readonly font: FontSelection;
  /** Height of the text on the page, in points. */
  readonly size: number;
  readonly colour: Colour;
}

/** "Replace the text" (spec § 2, nominal): the glyphs leave the file, the new text takes their place. */
export interface ReplaceEdit {
  readonly kind: 'replace';
  readonly id: string;
  readonly page: number;
  readonly glyphIds: readonly string[];
  readonly text: string;
  /** Start of the old text on its baseline. */
  readonly origin: Point;
  readonly angle: number;
  readonly style: TextStyle;
  /** A centred or right-aligned line keeps its centre or its right edge (D-062); else it starts at `origin`. */
  readonly anchor?: LineAnchor;
}

/** "Whiteout" (A9): text and images under the zone leave the file; a filled box covers it. */
export interface WhiteoutEdit {
  readonly kind: 'whiteout';
  readonly id: string;
  readonly page: number;
  readonly rect: Rect;
  readonly colour: Colour;
  /** Text written in the zone, on its first baseline. */
  readonly text?: { readonly value: string; readonly style: TextStyle };
}

/** "Add text" (A5): written into the page content, not as an annotation. */
export interface TextEdit {
  readonly kind: 'text';
  readonly id: string;
  readonly page: number;
  /** Start of the first line, on its baseline. */
  readonly origin: Point;
  /** One or more lines, separated by `\n`. */
  readonly text: string;
  readonly style: TextStyle;
}

/** "Image" (A6) and "Signature" (A7): pixels only, PNG or JPEG. */
export interface ImageEdit {
  readonly kind: 'image';
  readonly id: string;
  readonly page: number;
  readonly rect: Rect;
  readonly format: 'png' | 'jpeg';
  readonly bytes: Uint8Array;
  /** Quarter turns, clockwise. */
  readonly rotation: 0 | 90 | 180 | 270;
  readonly opacity: number;
  readonly signature: boolean;
}

export type AnnotationType =
  'highlight' | 'underline' | 'strike' | 'ink' | 'square' | 'circle' | 'line' | 'arrow' | 'note';

/** "Annotate" (A12): standard PDF annotations, with their appearance. */
export interface AnnotationEdit {
  readonly kind: 'annotation';
  readonly id: string;
  readonly page: number;
  readonly type: AnnotationType;
  /** The box of the annotation. */
  readonly rect: Rect;
  /** Highlight, underline, strike-out: one box per line of text. */
  readonly quads?: readonly Rect[];
  /** Ink: strokes; line and arrow: their two ends. */
  readonly paths?: readonly (readonly Point[])[];
  readonly colour: Colour;
  readonly opacity: number;
  readonly width: number;
  /** The text of a note. */
  readonly contents?: string;
}

export type Edit = ReplaceEdit | WhiteoutEdit | TextEdit | ImageEdit | AnnotationEdit;

export type FieldValue = string | boolean | readonly string[];

/** Everything the user did, applied to the original file in one complete write (spec § 4.1). */
export interface EditPlan {
  readonly edits: readonly Edit[];
  /** Values of form fields, by full name. */
  readonly fields: Readonly<Record<string, FieldValue>>;
  readonly flatten: boolean;
}

export const EMPTY_PLAN: EditPlan = { edits: [], fields: {}, flatten: false };
