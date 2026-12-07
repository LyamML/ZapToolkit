import type { Point } from '../../engines/pdf/content/Geometry';
import type { TextStyle } from '../../engines/pdf/edit/EditPlan';
import type { LineAnchor } from '../../engines/pdf/edit/LineAlignment';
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

/**
 * "Replace text" in progress (spec § 2, D-062): a run of a line, the new text and how it will
 * be written. The run keeps its start, centre or right edge (`anchor`).
 */
export interface ReplaceDraft {
  readonly page: number;
  readonly wordIds: readonly string[];
  /** The text of these words in the document. */
  readonly original: string;
  readonly text: string;
  /** The text the field opened with: Confirm waits for a change. */
  readonly initial: string;
  /** Characters chosen when the field opens: the word clicked, or all of a text replaced before. */
  readonly selection: { readonly start: number; readonly end: number };
  readonly style: TextStyle;
  readonly check: FontCheck | undefined;
  /** Start of the old text on its baseline, and the direction of the baseline. */
  readonly origin: Point;
  readonly angle: number;
  readonly anchor: LineAnchor | undefined;
  /** The replacement this draft changes, when the words were replaced before (D-062 § 2). */
  readonly editId: string | undefined;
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
