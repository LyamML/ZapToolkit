/** What a spreadsheet reads as the start of a formula (OWASP « CSV injection »). */
const FORMULA_START = new Set(['=', '+', '-', '@', '\t', '\r']);

/**
 * A text cell made inert for Excel and LibreOffice: an apostrophe in front when it starts
 * like a formula (spec § 5). Only texts are guarded, never numbers: `-12` read as a number
 * stays `-12`, the text `-2+3` becomes `'-2+3`. `undefined` when nothing changes.
 */
export function guardFormula(text: string): string | undefined {
  return FORMULA_START.has(text.charAt(0)) ? `'${text}` : undefined;
}
