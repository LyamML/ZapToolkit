import type { ReadOptions, Reading } from '../Reading';

/** The text given to each reader: trimmed as typed, and folded (lower case, no accents). */
export interface ReaderInput {
  readonly text: string;
  readonly folded: string;
  readonly options: ReadOptions;
}

/**
 * One way of reading the field (Strategy, spec § 6): it gives a reading, nothing when the
 * text is not its kind, or throws a `DateError` when the text is its kind but wrong
 * (`31/02/2026`).
 */
export interface InputReader {
  read(input: ReaderInput): Reading | undefined;
}
