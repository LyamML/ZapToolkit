/**
 * Escaping of field values, each function paired with its inverse so that reading a
 * code gives back exactly the fields it was made from.
 */
export const FieldEscaper = {
  /** MeCard and Wi-Fi values: `\ ; , : "` get a backslash. */
  meCard: (value: string): string => {
    return value.replace(/[\\;,:"]/g, (character) => `\\${character}`);
  },

  /** Inverse of {@link FieldEscaper.meCard}: drops the backslash before any character. */
  unMeCard: (value: string): string => {
    return value.replace(/\\(.)/gs, '$1');
  },

  /** vCard (RFC 2426) and iCalendar (RFC 5545) text: `\ ; ,` get a backslash, line breaks become `\n`. */
  vText: (value: string): string => {
    return value.replace(/[\\;,]/g, (character) => `\\${character}`).replace(/\r\n|\r|\n/g, '\\n');
  },

  /** Inverse of {@link FieldEscaper.vText}; `\N` is read as a line break too. */
  unVText: (value: string): string => {
    return value.replace(/\\(.)/gs, (_, character: string) =>
      character === 'n' || character === 'N' ? '\n' : character,
    );
  },

  /** Splits on a separator that is not escaped; escapes stay in the parts. */
  split: (text: string, separator: string): string[] => {
    const parts: string[] = [];
    let current = '';
    for (let index = 0; index < text.length; index += 1) {
      const character = text.charAt(index);
      if (character === '\\' && index + 1 < text.length) {
        current += character + text.charAt(index + 1);
        index += 1;
      } else if (character === separator) {
        parts.push(current);
        current = '';
      } else {
        current += character;
      }
    }
    parts.push(current);
    return parts;
  },
};
