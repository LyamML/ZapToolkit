const MAX_LENGTH = 120;
const FALLBACK = 'document';
// Characters Windows refuses in file names, plus control characters.
// eslint-disable-next-line no-control-regex -- control characters are exactly what we strip
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;
const PDF_EXTENSION = /\.pdf$/i;

/** Builds the names of the files the organiser produces, safe on every system. */
export const OutputName = {
  /** The source name without its extension, cleaned up. */
  base(sourceName: string): string {
    const cleaned = sourceName
      .replace(PDF_EXTENSION, '')
      .replace(FORBIDDEN, (character) => (character < ' ' || character === '\u007f' ? '' : '-'))
      .replace(/^[\s.]+|[\s.]+$/g, '')
      .slice(0, MAX_LENGTH)
      .trim();
    return cleaned === '' ? FALLBACK : cleaned;
  },

  pdf(sourceName: string, suffix: string): string {
    return `${OutputName.base(sourceName)}-${suffix}.pdf`;
  },

  /**
   * "quote-part-01.pdf": numbered with as many digits as the last part needs (2 at least).
   * `word` is "part" in the language of the page ("partie" in French).
   */
  part(sourceName: string, index: number, total: number, word: string): string {
    const width = Math.max(2, String(total).length);
    return OutputName.pdf(sourceName, `${word}-${String(index + 1).padStart(width, '0')}`);
  },

  /** "devis-p1-3.pdf", from a range label such as "1-3". */
  rangePart(sourceName: string, label: string): string {
    return OutputName.pdf(sourceName, `p${label.replace(/,\s*/g, '_')}`);
  },

  zip(sourceName: string, suffix: string): string {
    return `${OutputName.base(sourceName)}-${suffix}.zip`;
  },
} as const;
