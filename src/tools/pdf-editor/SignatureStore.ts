import { TOOL_DATA_PREFIX } from '../../app/local/toolData';

const KEY = `${TOOL_DATA_PREFIX}pdf-editor.signature`;
const PNG_DATA = /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/;
/** A signature is a small PNG; anything bigger in the storage is not ours. */
const MAX_LENGTH = 2_000_000;

/**
 * The signature the user chose to keep (A8): only when "Keep this signature in this
 * browser" is checked, never otherwise; "Erase local data" forgets it (TOOL_DATA_PREFIX).
 */
export class SignatureStore {
  constructor(private readonly storage: Storage | undefined) {}

  static forBrowser(): SignatureStore {
    try {
      return new SignatureStore(window.localStorage);
    } catch {
      return new SignatureStore(undefined);
    }
  }

  /** The kept signature, as a PNG data URL. */
  get(): string | undefined {
    try {
      const value = this.storage?.getItem(KEY) ?? undefined;
      return value !== undefined && value.length <= MAX_LENGTH && PNG_DATA.test(value)
        ? value
        : undefined;
    } catch {
      return undefined;
    }
  }

  /** Stores the signature; `false` when it is too big, not a PNG or the storage refuses. */
  keep(pngDataUrl: string): boolean {
    if (
      this.storage === undefined ||
      pngDataUrl.length > MAX_LENGTH ||
      !PNG_DATA.test(pngDataUrl)
    ) {
      return false;
    }
    try {
      this.storage.setItem(KEY, pngDataUrl);
      return true;
    } catch {
      // A full or blocked storage: the editor says the signature was not kept.
      return false;
    }
  }

  forget(): void {
    try {
      this.storage?.removeItem(KEY);
    } catch {
      // Nothing was kept.
    }
  }
}
