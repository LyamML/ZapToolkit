import type { SplitMode } from './PdfOrganizerSession';

/** What the split form holds, as typed: the fields keep their text until the split runs. */
export interface SplitSettings {
  readonly kind: SplitMode['kind'];
  readonly ranges: string;
  readonly size: string;
}

export const DEFAULT_SPLIT: SplitSettings = { kind: 'ranges', ranges: '', size: '1' };

/** The split to run, or undefined when the number of pages per part is not a whole number ≥ 1. */
export function splitModeOf(settings: SplitSettings): SplitMode | undefined {
  switch (settings.kind) {
    case 'ranges':
      return { kind: 'ranges', input: settings.ranges };
    case 'every': {
      const size = Number(settings.size);
      return Number.isInteger(size) && size >= 1 ? { kind: 'every', size } : undefined;
    }
    case 'each':
      return { kind: 'each' };
  }
}
