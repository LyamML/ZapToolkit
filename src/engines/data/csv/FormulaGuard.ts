/**
 * What a spreadsheet reads as the start of a formula (OWASP « CSV injection »), full-width
 * forms included: some spreadsheets turn `＝` into `=` on input.
 */
const FORMULA_START = new Set(['=', '+', '-', '@', '\u{ff1d}', '\u{ff0b}', '\u{ff0d}', '\u{ff20}']);

/** Spaces and line breaks a spreadsheet skips before it looks for a formula. */
const LEADING_SPACE = /^[\s\u{3000}]*/u;

/**
 * A text cell made inert for Excel and LibreOffice: an apostrophe in front when it starts
 * like a formula, after any leading spaces, tab or line break (spec § 5). Only texts are
 * guarded, never numbers: `-12` read as a number stays `-12`, the text `-2+3` becomes
 * `'-2+3`. `undefined` when nothing changes.
 */
export function guardFormula(text: string): string | undefined {
  const start = LEADING_SPACE.exec(text)?.[0].length ?? 0;
  return FORMULA_START.has(text.charAt(start)) ? `'${text}` : undefined;
}
