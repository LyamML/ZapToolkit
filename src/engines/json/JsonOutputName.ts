const MAX_LENGTH = 120;
// Characters Windows refuses in file names, plus control characters.
// eslint-disable-next-line no-control-regex -- control characters are exactly what we replace
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;
// Direction marks and overrides: a right-to-left override can hide the real extension.
const BIDI = /\p{Bidi_Control}/gu;
// Names Windows keeps for devices: "CON.json" cannot be created there.
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;
// What the workshop adds or the user's file already ends with.
const KNOWN_EXTENSION = /(\.(schema|example|query))?\.(json|jsonc|ts|txt)$/i;

/** What is saved: the document, or what a tab made from it (spec § 2.6). */
export type JsonOutputKind = 'document' | 'typescript' | 'schema' | 'example' | 'query';

const SUFFIX: Readonly<Record<JsonOutputKind, string>> = {
  document: '.json',
  typescript: '.ts',
  schema: '.schema.json',
  example: '.example.json',
  query: '.query.json',
};

function clean(text: string): string {
  return text
    .replace(FORBIDDEN, '-')
    .replace(BIDI, '')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, MAX_LENGTH)
    .trim();
}

/**
 * The name of a file opened without its known extension, made safe on every system (or
 * the default word when nothing is left); a device name of Windows gets `_` in front.
 * Shared with the data formats tool.
 */
export function safeFileStem(
  sourceName: string | undefined,
  fallback: string,
  knownExtension: RegExp,
): string {
  const stem = clean((sourceName ?? '').replace(knownExtension, '')) || clean(fallback) || 'data';
  const device = RESERVED.test(stem.split('.')[0]?.trim() ?? '');
  return `${device ? '_' : ''}${stem}`;
}

/** The names of the files the workshop saves, safe on every system. */
export const JsonOutputName = {
  /**
   * The name of the file opened (or the default word, "data" or "donnees"), its extension
   * replaced by the one of what is saved: "orders.json" gives "orders.ts".
   */
  for(sourceName: string | undefined, fallback: string, kind: JsonOutputKind): string {
    return `${safeFileStem(sourceName, fallback, KNOWN_EXTENSION)}${SUFFIX[kind]}`;
  },
};
