import { zipSync } from 'fflate';

export interface BundleFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** Packs several result files into one ZIP, for a single download. */
export class ZipBundle {
  pack(files: readonly BundleFile[]): Uint8Array {
    if (files.length === 0) {
      throw new RangeError('Cannot build a ZIP without files');
    }
    const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (const file of files) {
      // PDFs are already compressed: storing them is as small and much faster.
      entries[this.uniqueName(file.name, entries)] = [file.bytes, { level: 0 }];
    }
    return zipSync(entries);
  }

  private uniqueName(name: string, taken: Record<string, unknown>): string {
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : '';
    let candidate = name;
    for (let copy = 2; candidate in taken; copy += 1) {
      candidate = `${stem} (${String(copy)})${extension}`;
    }
    return candidate;
  }
}
