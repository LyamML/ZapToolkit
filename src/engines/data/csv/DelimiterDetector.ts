import { DATA_LIMITS } from '../DataLimits';
import { DELIMITERS } from '../DataOptions';
import { parseCsv } from './CsvParser';

export interface DelimiterGuess {
  readonly delimiter: string;
  /** Every line of the sample has the same number of fields, more than one. */
  readonly consistent: boolean;
  /** Non-empty lines compared. */
  readonly lines: number;
  /** Fields per line with this delimiter (the most frequent count). */
  readonly fields: number;
}

interface Candidate extends DelimiterGuess {
  /** Lines that have the most frequent count of fields. */
  readonly regular: number;
}

/**
 * Finds the delimiter of a text among `, ; tab |` (spec § 2.3): each candidate reads the
 * first 20 lines of the first 64 KB, quotes understood; the one that gives the same number
 * of fields (more than one) on every line wins, the most fields first; otherwise the most
 * regular one; `,` when no candidate splits anything. Deterministic, so the page can say
 * « séparateur `;` détecté ». Tolerant, text after a closing quote joins its cell, as the CSV
 * workshop reads it; otherwise such a line rules the candidate out.
 */
export function detectDelimiter(
  text: string,
  { tolerant = false }: { readonly tolerant?: boolean } = {},
): DelimiterGuess {
  const sample = sampleOf(text);
  const candidates = DELIMITERS.map((delimiter) => score(sample, delimiter, tolerant)).filter(
    (candidate): candidate is Candidate => candidate !== undefined && candidate.fields > 1,
  );
  const best = candidates.reduce<Candidate | undefined>(
    (winner, candidate) => (winner === undefined || better(candidate, winner) ? candidate : winner),
    undefined,
  );
  if (best === undefined) {
    return { delimiter: ',', consistent: false, lines: 0, fields: 1 };
  }
  const { delimiter, consistent, lines, fields } = best;
  return { delimiter, consistent, lines, fields };
}

function better(candidate: Candidate, winner: Candidate): boolean {
  if (candidate.consistent !== winner.consistent) return candidate.consistent;
  if (candidate.regular !== winner.regular) return candidate.regular > winner.regular;
  return candidate.fields > winner.fields;
}

/** The first 64 KB, cut at the last line break so that no line is cut. */
function sampleOf(text: string): string {
  if (text.length <= DATA_LIMITS.detectChars) return text;
  const lastBreak = text.lastIndexOf('\n', DATA_LIMITS.detectChars);
  return text.slice(0, lastBreak > 0 ? lastBreak : DATA_LIMITS.detectChars);
}

function score(sample: string, delimiter: string, tolerant: boolean): Candidate | undefined {
  let records;
  try {
    // A quote still open at the end of the sample drops its record.
    records = parseCsv(sample, {
      delimiter,
      maxRecords: DATA_LIMITS.detectLines,
      partial: true,
      tolerant,
    });
  } catch {
    return undefined; // Text after a closing quote: not this delimiter.
  }
  const counts = records
    .filter((record) => !(record.cells.length === 1 && record.cells[0] === ''))
    .map((record) => record.cells.length);
  if (counts.length === 0) return undefined;
  const frequency = new Map<number, number>();
  for (const count of counts) frequency.set(count, (frequency.get(count) ?? 0) + 1);
  let fields = 0;
  let regular = 0;
  for (const [count, times] of frequency) {
    if (times > regular || (times === regular && count > fields)) {
      fields = count;
      regular = times;
    }
  }
  return {
    delimiter,
    consistent: regular === counts.length && fields > 1,
    lines: counts.length,
    fields,
    regular,
  };
}
