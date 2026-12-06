/** Characters kept in the undo history, all steps together: about 60 MB of text. */
export const HISTORY_BUDGET = 30_000_000;

/**
 * Undo / redo over the texts of the editor. A long document is heavy: the oldest steps
 * are dropped once the texts kept weigh more than the budget, the current one always stays.
 */
export class TextHistory {
  private past: string[] = [];
  private future: string[] = [];

  constructor(
    private present: string,
    private readonly budget = HISTORY_BUDGET,
  ) {}

  get current(): string {
    return this.present;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Records a new text as one step; whatever could be redone is forgotten. */
  push(text: string): void {
    if (text === this.present) {
      return;
    }
    this.past.push(this.present);
    this.present = text;
    this.future = [];
    this.trim();
  }

  undo(): string {
    const previous = this.past.pop();
    if (previous !== undefined) {
      this.future.push(this.present);
      this.present = previous;
    }
    return this.present;
  }

  redo(): string {
    const next = this.future.pop();
    if (next !== undefined) {
      this.past.push(this.present);
      this.present = next;
    }
    return this.present;
  }

  private trim(): void {
    let weight = this.present.length + this.past.reduce((sum, text) => sum + text.length, 0);
    while (weight > this.budget && this.past.length > 0) {
      weight -= this.past.shift()?.length ?? 0;
    }
  }
}
