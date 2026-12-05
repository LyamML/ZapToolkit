import { Rotation } from './Rotation';

/** Serialisable form of a {@link PageRef}, used to cross the Web Worker boundary. */
export interface PageRefData {
  readonly sourceId: string;
  readonly pageIndex: number;
  readonly rotation: number;
}

/**
 * One page of a source document, with the rotation the user added to it. Immutable.
 *
 * The same page can appear several times in a sequence (duplicated, or added again):
 * each appearance is a numbered copy, so that every page of a sequence has its own key.
 *
 * A blank page is a page of a reserved source that no file can use (files get UUIDs):
 * it crosses the worker boundary as plain data like any other page.
 */
export class PageRef {
  /** The source of blank pages: not a file, so not a UUID. */
  private static readonly BLANK_SOURCE = 'blank';

  private constructor(
    readonly sourceId: string,
    /** Zero-based index of the page in its source document. */
    readonly pageIndex: number,
    readonly rotation: Rotation,
    /** 0 for the first appearance of the page, 1, 2… for its copies. */
    readonly copy: number,
  ) {}

  static of(sourceId: string, pageIndex: number, rotation: Rotation = Rotation.none()): PageRef {
    if (!Number.isInteger(pageIndex) || pageIndex < 0) {
      throw new RangeError(`A page index must be a whole number ≥ 0, got ${String(pageIndex)}`);
    }
    return new PageRef(sourceId, pageIndex, rotation, 0);
  }

  /** An empty page; the writer gives it the size of its neighbour. */
  static blank(): PageRef {
    return PageRef.of(PageRef.BLANK_SOURCE, 0);
  }

  static fromData(data: PageRefData): PageRef {
    return PageRef.of(data.sourceId, data.pageIndex, Rotation.of(data.rotation));
  }

  get isBlank(): boolean {
    return this.sourceId === PageRef.BLANK_SOURCE;
  }

  /** Which page of which source this is, the same for all its copies. */
  get origin(): string {
    return `${this.sourceId}:${String(this.pageIndex)}`;
  }

  /** Identifies this appearance of the page in a sequence, whatever its rotation. */
  get key(): string {
    return this.copy === 0 ? this.origin : `${this.origin}#${String(this.copy)}`;
  }

  rotated(quarterTurns: number): PageRef {
    return new PageRef(this.sourceId, this.pageIndex, this.rotation.plus(quarterTurns), this.copy);
  }

  withCopy(copy: number): PageRef {
    if (!Number.isInteger(copy) || copy < 0) {
      throw new RangeError(`A copy number must be a whole number ≥ 0, got ${String(copy)}`);
    }
    return new PageRef(this.sourceId, this.pageIndex, this.rotation, copy);
  }

  /** The copy number is left out: it only matters inside one sequence. */
  toData(): PageRefData {
    return { sourceId: this.sourceId, pageIndex: this.pageIndex, rotation: this.rotation.degrees };
  }
}
