import { Rotation } from './Rotation';

/** Serialisable form of a {@link PageRef}, used to cross the Web Worker boundary. */
export interface PageRefData {
  readonly sourceId: string;
  readonly pageIndex: number;
  readonly rotation: number;
}

/** One page of a source document, with the rotation the user added to it. Immutable. */
export class PageRef {
  private constructor(
    readonly sourceId: string,
    /** Zero-based index of the page in its source document. */
    readonly pageIndex: number,
    readonly rotation: Rotation,
  ) {}

  static of(sourceId: string, pageIndex: number, rotation: Rotation = Rotation.none()): PageRef {
    if (!Number.isInteger(pageIndex) || pageIndex < 0) {
      throw new RangeError(`A page index must be a whole number ≥ 0, got ${String(pageIndex)}`);
    }
    return new PageRef(sourceId, pageIndex, rotation);
  }

  static fromData(data: PageRefData): PageRef {
    return PageRef.of(data.sourceId, data.pageIndex, Rotation.of(data.rotation));
  }

  /** Identifies the page in its source, whatever its rotation. */
  get key(): string {
    return `${this.sourceId}:${String(this.pageIndex)}`;
  }

  rotated(quarterTurns: number): PageRef {
    return new PageRef(this.sourceId, this.pageIndex, this.rotation.plus(quarterTurns));
  }

  toData(): PageRefData {
    return { sourceId: this.sourceId, pageIndex: this.pageIndex, rotation: this.rotation.degrees };
  }
}
