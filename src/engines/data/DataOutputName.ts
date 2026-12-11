import { safeFileStem } from '../json/JsonOutputName';
import { formatInfo, type DataFormatId } from './DataFormat';

/** The extensions a source may have: the one of the output replaces it. */
const KNOWN_EXTENSION = /\.(csv|tsv|tab|txt|json|jsonl|ndjson|yaml|yml|xml|toml)$/i;

/** The name of the file saved (spec § 2.8), safe on every system. */
export const DataOutputName = {
  /**
   * The name of the file opened with the extension of the target (`clients.csv` →
   * `clients.json`), or the default word (`data`, `donnees`) when no file was opened.
   */
  for(sourceName: string | undefined, fallback: string, target: DataFormatId): string {
    return `${safeFileStem(sourceName, fallback, KNOWN_EXTENSION)}${formatInfo(target).extension}`;
  },
};
