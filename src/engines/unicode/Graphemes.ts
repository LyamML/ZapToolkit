/** Marks, joiners, variation selectors, skin tones and tags continue the cluster before them. */
const EXTENDS = /^(?:\p{M}|\u200d|[\ufe00-\ufe0f]|[\u{1f3fb}-\u{1f3ff}]|[\u{e0020}-\u{e007f}])$/u;
const REGIONAL_INDICATOR = /^[\u{1f1e6}-\u{1f1ff}]$/u;

/**
 * The UTF-16 offset where each grapheme cluster (what a reader calls a character) starts.
 * `Intl.Segmenter` cuts them by the Unicode rules; where a browser lacks it (`segmenter` is
 * `null`), a simpler cut keeps the common clusters whole: accents, emoji sequences, flags, CRLF.
 */
export function graphemeStarts(
  text: string,
  segmenter: Intl.Segmenter | null = defaultSegmenter(),
): Uint32Array {
  if (segmenter === null) return fallbackStarts(text);
  // One slot per code unit at most: trimmed at the end.
  const starts = new Uint32Array(text.length);
  let count = 0;
  let chunkStart = 0;
  for (let index = 1; index <= text.length; index++) {
    if (index < text.length && !isSafeBoundary(text, index)) continue;
    // The chunk holds one character of Latin-1 or Latin Extended (or a CRLF), unless it holds
    // something that may join its neighbours: then the segmenter cuts it.
    if (index - chunkStart === 1 || isCrLf(text, chunkStart, index)) {
      starts[count++] = chunkStart;
    } else {
      for (const { index: inner } of segmenter.segment(text.slice(chunkStart, index))) {
        starts[count++] = chunkStart + inner;
      }
    }
    chunkStart = index;
  }
  return starts.slice(0, count);
}

/** Nothing below U+0300 joins its neighbours (no mark, joiner or prepended sign), but CR LF. */
const SIMPLE_BELOW = 0x300;

/**
 * Whether a cluster surely ends before `index`: both code units around it are simple, so a
 * long text of ordinary letters is cut here without asking the segmenter, which is slow.
 */
function isSafeBoundary(text: string, index: number): boolean {
  const before = text.charCodeAt(index - 1);
  const after = text.charCodeAt(index);
  return before < SIMPLE_BELOW && after < SIMPLE_BELOW && !(before === 0x0d && after === 0x0a);
}

function isCrLf(text: string, start: number, end: number): boolean {
  return (
    end - start === 2 && text.charCodeAt(start) === 0x0d && text.charCodeAt(start + 1) === 0x0a
  );
}

function defaultSegmenter(): Intl.Segmenter | null {
  return typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;
}

function fallbackStarts(text: string): Uint32Array {
  const starts: number[] = [];
  let previous = '';
  let offset = 0;
  let indicators = 0;
  for (const character of text) {
    const joinsPrevious =
      previous !== '' &&
      (EXTENDS.test(character) ||
        previous === '\u200d' ||
        (previous === '\r' && character === '\n') ||
        (REGIONAL_INDICATOR.test(character) && indicators % 2 === 1));
    if (!joinsPrevious) starts.push(offset);
    indicators = REGIONAL_INDICATOR.test(character) ? indicators + 1 : 0;
    previous = character;
    offset += character.length;
  }
  return Uint32Array.from(starts);
}
