import type { RedactedFile } from '../../workers/pdfRedactProtocol';

/** The verified file as the page holds it: bytes ready to save, and what was found. */
export type RedactionOutcomeFile = Omit<RedactedFile, 'bytes'> & { readonly bytes: Uint8Array };
