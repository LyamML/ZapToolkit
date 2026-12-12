/** The part of `Storage` the handoff uses; a fake stands in for it in tests. */
export type HandoffStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * Carries a JSON between the JSON workshop, the type converter and the data formats tool
 * ("Other languages", D-055 § 1; "Other formats", spec 2.6) in `sessionStorage`, never in
 * the address. The key is erased as soon as it is read, so the text opens once and is not
 * kept in the browser.
 */
export class TextHandoff {
  constructor(
    private readonly key: string,
    private readonly storage: () => HandoffStorage | undefined,
  ) {}

  /** Whether the text was kept: a storage full or refused keeps nothing. */
  offer(text: string): boolean {
    try {
      const storage = this.storage();
      storage?.setItem(this.key, text);
      return storage !== undefined;
    } catch {
      // Storage full or refused: the other tool opens on its example.
      return false;
    }
  }

  /** The text offered, left in place: for a render React may repeat; `take` erases it. */
  peek(): string | undefined {
    try {
      return this.storage()?.getItem(this.key) ?? undefined;
    } catch {
      return undefined;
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

const sessionStorageOf = (): HandoffStorage | undefined =>
  typeof window === 'undefined' ? undefined : window.sessionStorage;

/** The JSON the workshop hands to the type converter. */
export const converterHandoff = new TextHandoff('zap.converter.source', sessionStorageOf);

/** The JSON the workshop hands to the data formats tool ("Other formats", spec 2.6). */
export const dataHandoff = new TextHandoff('zap.data.source', sessionStorageOf);

/** The JSON the data formats tool hands to the workshop ("Open in the JSON workshop"). */
export const workshopHandoff = new TextHandoff('zap.workshop.source', sessionStorageOf);

/** The CSV the data formats tool hands to the CSV workshop (« Ouvrir dans l'Atelier CSV »). */
export const csvWorkshopHandoff = new TextHandoff('zap.csv.source', sessionStorageOf);

/** The CSV the CSV workshop hands to the data formats tool (« Autre format… », spec § 2.7). */
export const csvToDataHandoff = new TextHandoff('zap.data.csv', sessionStorageOf);
