const HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"
/** PDF readers accept a little junk before the header; the usual tolerance is 1024 bytes. */
const SEARCH_WINDOW = 1024;

/** Checks that a file is a PDF from its content, never from its name or announced type. */
export const PdfSignature = {
  isPdf(bytes: Uint8Array): boolean {
    const lastStart = Math.min(bytes.length, SEARCH_WINDOW) - HEADER.length;
    for (let start = 0; start <= lastStart; start += 1) {
      if (HEADER.every((byte, offset) => bytes[start + offset] === byte)) {
        return true;
      }
    }
    return false;
  },
} as const;
