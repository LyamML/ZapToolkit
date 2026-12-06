import type { Point } from '../../engines/pdf/content/Geometry';
import type { TextStyle } from '../../engines/pdf/edit/EditPlan';
import type { FontCheck, SearchMatch } from '../../engines/pdf/edit/PdfEditorDocument';
import type { PlacedImageFile } from './imageFiles';

export type AnnotateTool = 'highlight' | 'underline' | 'strike' | 'ink' | 'shape' | 'note';
export type ShapeType = 'square' | 'circle' | 'line' | 'arrow';

/** The settings of the Annotate tool, kept between two annotations. */
export interface AnnotateSettings {
  readonly tool: AnnotateTool;
  readonly shape: ShapeType;
  readonly colour: string;
  readonly opacity: number;
  readonly width: number;
}

/** "Replace text" in progress (spec § 2): the words, the new text and how it will be written. */
export interface ReplaceDraft {
  readonly page: number;
  readonly wordIds: readonly string[];
  readonly scope: 'word' | 'line';
  readonly original: string;
  readonly text: string;
  readonly style: TextStyle;
  readonly check: FontCheck | undefined;
}

/** A text being typed on the page, before it becomes an edit. */
export interface TextDraft {
  readonly page: number;
  readonly origin: Point;
  readonly text: string;
}

/** The search bar (Ctrl F): the query, its results and the one shown. */
export interface SearchState {
  readonly query: string;
  readonly matches: readonly SearchMatch[];
  readonly index: number;
}

/** An image or a signature chosen, waiting for a place on the page. */
export type PendingImage = PlacedImageFile & { readonly signature: boolean };

/** What an image file was, for the panel: its name and size in pixels. */
export interface ImageInfo {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}
