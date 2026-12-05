/**
 * What is being dragged in the organiser: a page of the new PDF (to move it), or a page
 * of a loaded file (to insert it). Kept in React, not in the DataTransfer, which only
 * carries text and cannot be read before the drop.
 */
export type DraggedPage =
  | { readonly kind: 'output'; readonly position: number }
  | { readonly kind: 'source'; readonly sourceId: string; readonly pageIndex: number };

export interface DragControl {
  readonly current: () => DraggedPage | undefined;
  readonly start: (page: DraggedPage) => void;
  readonly end: () => void;
}
