/*
 * A text box turns every CR LF and every CR into a single line feed, for the page and for what
 * it reports back. The inspector must see the CR that the text really has, so it keeps the
 * raw text itself and maps the box's positions and edits onto it.
 */

/** The text as a text box shows it: every line break is one line feed. */
export function normalised(raw: string): string {
  return raw.replace(/\r\n?/g, '\n');
}

/** The offset in the raw text of an offset in its normalised form. */
export function toRawOffset(raw: string, normalisedOffset: number): number {
  let seen = 0;
  let index = 0;
  while (index < raw.length && seen < normalisedOffset) {
    index += raw.charCodeAt(index) === 0x0d && raw.charCodeAt(index + 1) === 0x0a ? 2 : 1;
    seen++;
  }
  return index;
}

/**
 * The raw text after the text box reports `edited` as its new value: the one change, found by
 * the common start and end, is made in the raw text, so the CR around it stay.
 */
export function editRaw(raw: string, edited: string): string {
  const before = normalised(raw);
  if (before === edited) return raw;
  let start = 0;
  const shortest = Math.min(before.length, edited.length);
  while (start < shortest && before.charCodeAt(start) === edited.charCodeAt(start)) start++;
  let end = 0;
  while (
    end < shortest - start &&
    before.charCodeAt(before.length - 1 - end) === edited.charCodeAt(edited.length - 1 - end)
  ) {
    end++;
  }
  const rawStart = toRawOffset(raw, start);
  const rawEnd = toRawOffset(raw, before.length - end);
  return raw.slice(0, rawStart) + edited.slice(start, edited.length - end) + raw.slice(rawEnd);
}

/**
 * A pasted text, with its CR, in place of the selection `start`–`end` of the text box. Also the
 * position of the caret after it, in the text box's offsets.
 */
export function insertRaw(
  raw: string,
  start: number,
  end: number,
  pasted: string,
): { readonly text: string; readonly caret: number } {
  const text = raw.slice(0, toRawOffset(raw, start)) + pasted + raw.slice(toRawOffset(raw, end));
  return { text, caret: start + normalised(pasted).length };
}
