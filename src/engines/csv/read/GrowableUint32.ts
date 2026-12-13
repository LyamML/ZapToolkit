/** A list of unsigned 32-bit integers that grows by doubling: one typed array, no boxing. */
export class GrowableUint32 {
  private data: Uint32Array;
  private size = 0;

  constructor(capacity = 1024) {
    this.data = new Uint32Array(Math.max(1, capacity));
  }

  get length(): number {
    return this.size;
  }

  push(value: number): void {
    if (this.size === this.data.length) {
      const bigger = new Uint32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data[this.size] = value;
    this.size += 1;
  }

  /** The values pushed, in an array of their exact length. */
  finish(): Uint32Array {
    return this.data.slice(0, this.size);
  }
}
