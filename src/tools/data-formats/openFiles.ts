import { DATA_LIMITS } from '../../engines/data/DataLimits';
import type { DataNotice } from './DataFormatsSession';

/** What opening files changes in the tool. */
interface OpenTarget {
  openBytes(fileName: string, bytes: Uint8Array): Promise<void>;
  showNotice(notice: DataNotice | undefined): void;
}

/**
 * Opens a dropped or chosen file as the source (spec 2.8): the first one only, a line says
 * the others are ignored. A file over the limit is refused before it is read (E3); the
 * worker decodes it, so a file that is not a text is refused there (E12).
 */
export async function openDataFiles(files: readonly File[], target: OpenTarget): Promise<void> {
  const first = files[0];
  if (first === undefined) return;
  if (first.size > DATA_LIMITS.maxBytes) {
    target.showNotice({
      code: 'too-large',
      details: { bytes: first.size, limit: DATA_LIMITS.maxBytes },
    });
    return;
  }
  await target.openBytes(first.name, new Uint8Array(await first.arrayBuffer()));
  if (files.length > 1) target.showNotice({ code: 'first-only' });
}
