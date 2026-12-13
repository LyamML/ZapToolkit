/**
 * Carries the files dropped on the home page to the tool that opens them, in memory only.
 * The tool checks their content again: the name and type tested here are only a hint.
 */
export class FileHandoff {
  private files: readonly File[] = [];

  offer(files: readonly File[]): void {
    this.files = files;
  }

  /** The files offered since the last call, then nothing. */
  take(): readonly File[] {
    const files = this.files;
    this.files = [];
    return files;
  }
}

/** The one handoff of the page, shared by the home page and the tools. */
export const fileHandoff = new FileHandoff();

function looksLikePdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

const IMAGE_EXTENSION = /\.(jpe?g|png|webp|avif|gif|bmp|svg|heic|heif)$/i;

/** HEIC goes too: the tool says clearly why it refuses it (E1). */
function looksLikeImage(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSION.test(file.name);
}

function looksLikeJson(file: File): boolean {
  return file.type === 'application/json' || file.name.toLowerCase().endsWith('.json');
}

const DATA_EXTENSION = /\.(csv|tsv|yaml|yml|xml|toml|jsonl|ndjson)$/i;

const TABLE_EXTENSION = /\.(csv|tsv)$/i;

/** A table, for the CSV workshop (spec § 1, question 4). */
function looksLikeTable(file: File): boolean {
  return TABLE_EXTENSION.test(file.name);
}

/** The formats of the data formats tool, but JSON, which has its own workshop. */
function looksLikeData(file: File): boolean {
  return DATA_EXTENSION.test(file.name);
}

/** The tool that opens these files, when there is one yet. */
export function toolPathFor(files: readonly File[]): string | undefined {
  if (files.length === 0) {
    return undefined;
  }
  if (files.every(looksLikePdf)) {
    return '/pdf/organize';
  }
  if (files.every(looksLikeImage)) {
    return '/images/optimize';
  }
  if (files.every(looksLikeJson)) {
    return '/data/json';
  }
  if (files.every(looksLikeTable)) {
    return '/data/csv';
  }
  if (files.every(looksLikeData)) {
    return '/data/convert';
  }
  return undefined;
}
