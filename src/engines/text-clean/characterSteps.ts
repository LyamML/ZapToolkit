import { TextCleaner } from '../unicode/TextCleaner';
import type { QuoteStyle } from './CleanOptions';

/** What a step does to a text as a whole: the text left, and how many things it changed. */
export interface TextStep {
  readonly text: string;
  readonly count: number;
}

const unicode = new TextCleaner();

const COMMENT = /<!--[\s\S]*?-->/g;
const HIDDEN_BLOCK = /<(script|style)\b[\s\S]*?<\/\1\s*>/gi;
/** A tag is a `<` and a letter (or `/`, `!`), so that `2 < 3` stays as it is. */
const TAG = /<\/?[a-zA-Z!][^>]*>/g;
const LINE_BREAKING_TAG =
  /^<(?:br|\/(?:p|div|li|ul|ol|h[1-6]|tr|table|section|article|header|footer|blockquote|pre))\b/i;
const ENTITY = /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi;
const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\xa0',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  euro: '€',
};

function fromCodePoint(code: number): string | undefined {
  return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code)
    : undefined;
}

/** Tags out (a line break where a block ends), the entities known written as characters. */
export function stripHtml(text: string): TextStep {
  let count = 0;
  let out = text.replace(COMMENT, () => {
    count++;
    return '';
  });
  out = out.replace(HIDDEN_BLOCK, () => {
    count++;
    return '';
  });
  out = out.replace(TAG, (tag) => {
    count++;
    return LINE_BREAKING_TAG.test(tag) ? '\n' : '';
  });
  out = out.replace(ENTITY, (entity, decimal?: string, hex?: string, name?: string) => {
    const found =
      decimal !== undefined
        ? fromCodePoint(Number(decimal))
        : hex !== undefined
          ? fromCodePoint(parseInt(hex, 16))
          : NAMED_ENTITIES[(name ?? '').toLowerCase()];
    if (found === undefined) return entity;
    count++;
    return found;
  });
  return { text: out, count };
}

/**
 * An emoji with what goes with it: a skin tone, a variation selector, the joiners of a family,
 * the tags of a flag; a flag of two regional indicators; a keycap. A symbol that is text by
 * default (©, ™, a bare ❤) stays unless it is asked for as an emoji with U+FE0F.
 */
const EMOJI =
  /(?:\p{Regional_Indicator}{2}|\p{Emoji_Presentation}|\p{Extended_Pictographic}️|[0-9#*]️?⃣)(?:\p{Emoji_Modifier}|️|[\u{E0020}-\u{E007F}]|‍(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}️?))*/gu;

export function removeEmoji(text: string): TextStep {
  let count = 0;
  const out = text.replace(EMOJI, () => {
    count++;
    return '';
  });
  return { text: out, count };
}

export function removeInvisible(text: string): TextStep {
  const { text: out, count = 0 } = unicode.apply(text, { type: 'remove-invisible' });
  return { text: out, count };
}

/** A no-break space that French typography wants: before `; : ! ? »`, after `«`. */
const FRENCH_SPACE = /([\xa0\u{202f}](?=[;:!?»])|(?<=«)[\xa0\u{202f}])/u;

/** No-break and special spaces become plain ones; the French ones stay when asked. */
export function plainSpaces(text: string, keepFrench: boolean): TextStep {
  if (!keepFrench) {
    const { text: out, count = 0 } = unicode.apply(text, { type: 'plain-spaces' });
    return { text: out, count };
  }
  let count = 0;
  // Split with a capture: the pieces at odd places are the spaces to keep.
  const pieces = text.split(FRENCH_SPACE).map((piece, index) => {
    if (index % 2 === 1) return piece;
    const { text: out, count: changed = 0 } = unicode.apply(piece, { type: 'plain-spaces' });
    count += changed;
    return out;
  });
  return { text: pieces.join(''), count };
}

const OPENING_BEFORE = /[\s([{<—–/-]/u;
const QUOTE_MARKS = /[“”„‟‘’‚‛]/gu;

/** Straight quotes become curly ones, by what is around them; or curly ones become straight. */
export function quotes(text: string, style: Exclude<QuoteStyle, 'keep'>): TextStep {
  let count = 0;
  if (style === 'straight') {
    const out = text.replace(QUOTE_MARKS, (mark) => {
      count++;
      return /[“”„‟]/u.test(mark) ? '"' : "'";
    });
    return { text: out, count };
  }
  const out = text.replace(/["']/g, (mark, offset: number) => {
    const before = offset === 0 ? undefined : text[offset - 1];
    const after = text[offset + 1];
    const opens =
      (before === undefined || OPENING_BEFORE.test(before)) &&
      after !== undefined &&
      !/\s/u.test(after);
    count++;
    if (mark === '"') return opens ? '“' : '”';
    return opens ? '‘' : '’';
  });
  return { text: out, count };
}
