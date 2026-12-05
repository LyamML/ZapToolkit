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
    // Names already used, in lower case: Windows and macOS see "A.png" and "a.png" as one file.
    const taken = new Set<string>();
    for (const file of files) {
      const name = this.uniqueName(file.name, taken);
      taken.add(name.toLowerCase());
      // PDFs and images are already compressed: storing them is as small and much faster.
      entries[name] = [file.bytes, { level: 0 }];
    }
    return zipSync(entries);
  }

  private uniqueName(name: string, taken: ReadonlySet<string>): string {
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const extension = dot > 0 ? name.slice(dot) : '';
    let candidate = name;
    for (let copy = 2; taken.has(candidate.toLowerCase()); copy += 1) {
      candidate = `${stem} (${String(copy)})${extension}`;
    }
    return candidate;
  }
}
