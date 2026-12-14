import { KIND_INFO, kindOf } from './CharacterKinds';

export type NormalForm = 'NFC' | 'NFD' | 'NFKC' | 'NFKD';
export type LineEnding = 'lf' | 'crlf' | 'cr';

/** What a cleanup does to a text. */
export type CleanAction =
  /** Takes out what prints nothing and is not a space or a line break. */
  | { readonly type: 'remove-invisible' }
  | { readonly type: 'normalise'; readonly form: NormalForm }
  /** No-break and special spaces become plain spaces. */
  | { readonly type: 'plain-spaces' }
  | { readonly type: 'line-endings'; readonly ending: LineEnding };

export interface CleanResult {
  readonly text: string;
  readonly changed: boolean;
  /** How many characters were removed or replaced; not given for a normalisation. */
  readonly count?: number;
}

/** Spaces that become a plain one: every Unicode space but the ideographic space of CJK text. */
const SPECIAL_SPACES = /[\u00a0\u1680\u2000-\u200a\u202f\u205f]/g;

/** Scripts whose words need the zero-width (non-)joiner: removing it changes the writing. */
const JOINING_SCRIPTS =
  /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Mongolian}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}]/u;
const PICTOGRAPH = /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{fe0f}]$/u;
const EMOJI_PICTOGRAPH = /^\p{Extended_Pictographic}$/u;
/** What a variation selector may follow: an emoji (digits and # * included), an ideograph. */
const VARIABLE = /^[\p{Emoji}\p{Script=Han}\p{Script=Mongolian}]$/u;
const WAVING_BLACK_FLAG = 0x1f3f4;
const CANCEL_TAG = 0xe007f;

function matches(pattern: RegExp, codePoint: number | undefined): boolean {
  return codePoint !== undefined && pattern.test(String.fromCodePoint(codePoint));
}

/**
 * Cleans a text: the invisible characters out, a normal form, plain spaces, one line ending.
 * Each action is pure and works in one pass, so a text of a megabyte takes a moment.
 */
export class TextCleaner {
  apply(text: string, action: CleanAction): CleanResult {
    switch (action.type) {
      case 'remove-invisible':
        return this.#removeInvisible(text);
      case 'normalise': {
        const normalised = text.normalize(action.form);
        return { text: normalised, changed: normalised !== text };
      }
      case 'plain-spaces': {
        let count = 0;
        const replaced = text.replace(SPECIAL_SPACES, () => {
          count++;
          return ' ';
        });
        return { text: replaced, changed: count > 0, count };
      }
      case 'line-endings':
        return this.#lineEndings(text, action.ending);
    }
  }

  #removeInvisible(text: string): CleanResult {
    let kept = '';
    let runStart = 0;
    let count = 0;
    let previous: number | undefined;
    let keepingTags = false;
    for (let offset = 0; offset < text.length;) {
      const codePoint = text.codePointAt(offset) ?? 0;
      const width = codePoint > 0xffff ? 2 : 1;
      const kind = kindOf(codePoint);
      let drop = false;
      if (kind !== undefined && KIND_INFO[kind].invisible) {
        const next = text.codePointAt(offset + width);
        drop = !(
          (kind === 'zero-width-joiner' && this.#joinerNeeded(previous, next, true)) ||
          (kind === 'zero-width-non-joiner' && this.#joinerNeeded(previous, next, false)) ||
          (kind === 'variation-selector' && matches(VARIABLE, previous)) ||
          (kind === 'tag' && keepingTags)
        );
      }
      // The tags of a flag such as England follow the waving black flag, up to the cancel tag.
      keepingTags =
        kind === 'tag'
          ? keepingTags && !drop && codePoint !== CANCEL_TAG
          : codePoint === WAVING_BLACK_FLAG;
      if (drop) {
        kept += text.slice(runStart, offset);
        runStart = offset + width;
        count++;
      }
      previous = codePoint;
      offset += width;
    }
    kept += text.slice(runStart);
    return { text: kept, changed: count > 0, count };
  }

  /** A joiner between two emoji, or next to a letter of a script that writes with it. */
  #joinerNeeded(
    previous: number | undefined,
    next: number | undefined,
    emojiToo: boolean,
  ): boolean {
    if (emojiToo && matches(PICTOGRAPH, previous) && matches(EMOJI_PICTOGRAPH, next)) return true;
    return matches(JOINING_SCRIPTS, previous) || matches(JOINING_SCRIPTS, next);
  }

  #lineEndings(text: string, ending: LineEnding): CleanResult {
    const target = ending === 'lf' ? '\n' : ending === 'crlf' ? '\r\n' : '\r';
    let count = 0;
    const written = text.replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, (found) => {
      if (found === target) return found;
      count++;
      return target;
    });
    return { text: written, changed: count > 0, count };
  }
}
