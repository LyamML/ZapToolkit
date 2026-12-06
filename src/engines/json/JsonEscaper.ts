import { JsonError } from './JsonError';
import { JSON_LIMITS } from './JsonLimits';
import { utf8Length } from './JsonParser';

/** @throws JsonError `too-large` past the size limit of the workshop. */
function withinLimit(text: string): string {
  const bytes = utf8Length(text);
  if (bytes > JSON_LIMITS.maxBytes) {
    throw new JsonError('too-large', 'The text is over the size limit', { bytes });
  }
  return text;
}

/**
 * Turns a whole JSON text into one JSON string (`{"a": 1}` → `"{\"a\": 1}"`), as it is
 * pasted into code or into another JSON. The text is kept as it is, spaces included.
 */
export function escapeJson(text: string): string {
  return withinLimit(JSON.stringify(text));
}

function decodeString(literal: string): string | undefined {
  try {
    const value: unknown = JSON.parse(literal);
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The other way: an escaped JSON string back to its text. The quotes around it may be
 * missing (`{\"a\": 1}` as copied from a log).
 * @throws JsonError `too-large` past the size limit, `not-escaped` when the text is not an
 *   escaped string.
 */
export function unescapeJson(text: string): string {
  const trimmed = withinLimit(text).trim();
  const value =
    (trimmed.startsWith('"') ? decodeString(trimmed) : undefined) ?? decodeString(`"${trimmed}"`);
  if (value === undefined) {
    throw new JsonError('not-escaped', 'The text is not an escaped JSON string');
  }
  return value;
}
