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

/** The tool that opens these files, when there is one yet. */
export function toolPathFor(files: readonly File[]): string | undefined {
  if (files.length > 0 && files.every(looksLikePdf)) {
    return '/pdf/organiser';
  }
  return undefined;
}
