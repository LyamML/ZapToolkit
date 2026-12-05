/** One property line of a vCard or an iCalendar text: `GROUP.NAME;PARAM=X:value`. */
export interface ContentLine {
  /** Upper-case name, without its group (`item1.TEL` → `TEL`). */
  readonly name: string;
  /** Raw parameters, upper-case (`TYPE=CELL`, `CELL`, `VALUE=DATE`). */
  readonly params: readonly string[];
  /** Value, still escaped. */
  readonly value: string;
}

const CRLF = '\r\n';
const MAX_LINE_BYTES = 75;
const utf8 = new TextEncoder();

/** Line handling shared by vCard (RFC 2426) and iCalendar (RFC 5545). */
export const ContentLines = {
  /**
   * Joins logical lines with CRLF, as both formats require, folding them on request.
   * Throws `RangeError` if a line holds a line break: whatever a field contains, it can
   * never add a property (last guard against injection; escaping is the first).
   */
  join: (lines: readonly string[], options: { fold?: boolean } = {}): string => {
    return ContentLines.checked(lines, options.fold ?? false).join(CRLF);
  },

  /** A whole `.vcf` or `.ics` file: every line checked, folded and ended by CRLF. */
  file: (lines: readonly string[]): string => {
    return ContentLines.checked(lines, true)
      .map((line) => `${line}${CRLF}`)
      .join('');
  },

  checked: (lines: readonly string[], fold: boolean): string[] => {
    return lines.map((line) => {
      if (/[\r\n]/.test(line)) {
        throw new RangeError('A content line cannot hold a line break');
      }
      return fold ? ContentLines.fold(line) : line;
    });
  },

  /**
   * Folds a line longer than 75 bytes: CRLF then a space, never inside a character.
   * Required by RFC 5545; RFC 2426 only recommends it.
   */
  fold: (line: string): string => {
    const chunks: string[] = [];
    let current = '';
    let currentBytes = 0;
    for (const character of line) {
      const bytes = utf8.encode(character).length;
      const limit = chunks.length === 0 ? MAX_LINE_BYTES : MAX_LINE_BYTES - 1;
      if (currentBytes + bytes > limit) {
        chunks.push(current);
        current = '';
        currentBytes = 0;
      }
      current += character;
      currentBytes += bytes;
    }
    chunks.push(current);
    return chunks.join(`${CRLF} `);
  },

  /** Splits a text into logical lines: any line end, folded lines joined back. */
  unfold: (text: string): string[] => {
    return text
      .replace(/\r\n|\r/g, '\n')
      .replace(/\n[ \t]/g, '')
      .split('\n');
  },

  /** Reads a property line; `undefined` when it has no `:`. */
  parse: (line: string): ContentLine | undefined => {
    const colon = line.indexOf(':');
    if (colon <= 0) {
      return undefined;
    }
    const [qualifiedName = '', ...params] = line.slice(0, colon).toUpperCase().split(';');
    const name = qualifiedName.slice(qualifiedName.lastIndexOf('.') + 1);
    return { name, params, value: line.slice(colon + 1) };
  },
};
