/** The part of `Storage` the handoff uses; a fake stands in for it in tests. */
export type HandoffStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Carries a JSON from the JSON workshop to the type converter ("Other languages", D-055
 * § 1) in `sessionStorage`, never in the address. The key is erased as soon as it is read,
 * so the text opens once and is not kept in the browser.
 */
export class TextHandoff {
  constructor(
    private readonly key: string,
    private readonly storage: () => HandoffStorage | undefined,
  ) {}

  offer(text: string): void {
    try {
      this.storage()?.setItem(this.key, text);
    } catch {
      // Storage full or refused: the converter opens on its example.
    }
  }

  /** The text offered, then nothing. */
  take(): string | undefined {
    try {
      const storage = this.storage();
      const text = storage?.getItem(this.key) ?? undefined;
      storage?.removeItem(this.key);
      return text;
    } catch {
      return undefined;
    }
  }
}

/** The JSON the workshop hands to the type converter. */
export const converterHandoff = new TextHandoff('zap.converter.source', () =>
  typeof window === 'undefined' ? undefined : window.sessionStorage,
);
