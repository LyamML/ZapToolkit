/** Quoted-printable values of vCard 2.1 (RFC 2045 § 6.7). */
export const QuotedPrintable = {
  /** True when a property's parameters announce quoted-printable (`ENCODING=QUOTED-PRINTABLE` or bare). */
  isEncoded: (params: readonly string[]): boolean => {
    return params.some(
      (param) => param === 'QUOTED-PRINTABLE' || param === 'ENCODING=QUOTED-PRINTABLE',
    );
  },

  /** Decodes `=XX` bytes in the given charset (UTF-8 when absent or unknown to the browser). */
  decode: (value: string, charset = 'UTF-8'): string => {
    const bytes: number[] = [];
    for (let index = 0; index < value.length; index += 1) {
      const hex = value.slice(index + 1, index + 3);
      if (value.charAt(index) === '=' && /^[0-9A-Fa-f]{2}$/.test(hex)) {
        bytes.push(Number.parseInt(hex, 16));
        index += 2;
      } else {
        bytes.push(...new TextEncoder().encode(value.charAt(index)));
      }
    }
    return QuotedPrintable.decoder(charset).decode(new Uint8Array(bytes));
  },

  decoder: (charset: string): TextDecoder => {
    try {
      return new TextDecoder(charset);
    } catch (error) {
      if (error instanceof RangeError) {
        return new TextDecoder('utf-8');
      }
      throw error;
    }
  },
};
