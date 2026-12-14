import { KINDS, KIND_INFO, kindOf, markOf, type CharacterKind } from './CharacterKinds';
import { nameOf } from './CharacterNames';
import { categoryOf, formatCodePoint, utf16Units, utf8Bytes, utf8Length } from './CodePoint';
import { ConfusableScanner, type ConfusableReport, type Lookalike } from './ConfusableScanner';
import { graphemeStarts } from './Graphemes';

export interface TextLengths {
  /** What a reader counts as characters. */
  readonly graphemes: number;
  readonly codePoints: number;
  /** What JavaScript's `length` counts. */
  readonly utf16Units: number;
  readonly utf8Bytes: number;
}

export interface KindCount {
  readonly kind: CharacterKind;
  readonly count: number;
}

/** One code point of a character: what it is, and how it is written in bytes. */
export interface CharacterPart {
  readonly codePoint: number;
  /** `U+00E9`. */
  readonly hex: string;
  readonly character: string;
  /** The Unicode name, when this tool knows it. */
  readonly name: string | undefined;
  /** The general category: `Lu`, `Zs`, `Cf`… */
  readonly category: string;
  readonly utf8: readonly number[];
  readonly utf16: readonly number[];
  readonly kind?: CharacterKind;
}

/** One grapheme cluster of the text: the character a reader sees, and what it is made of. */
export interface CharacterRow {
  /** Number of the cluster in the text, from 0. */
  readonly index: number;
  /** Where it starts in the text, in UTF-16 units. */
  readonly offset: number;
  readonly text: string;
  readonly parts: readonly CharacterPart[];
  /** The bytes of the whole cluster. */
  readonly utf8: readonly number[];
  readonly utf16: readonly number[];
  /** The first invisible or special kind among its code points. */
  readonly kind?: CharacterKind;
  readonly lookalike?: Lookalike;
}

export type VisibleSegment =
  | { readonly type: 'text'; readonly text: string }
  | {
      readonly type: 'mark';
      /** What stands for the character: `·`, `→`, `NBSP`, `ZWSP`… */
      readonly mark: string;
      readonly kind: CharacterKind;
      readonly codePoint: number;
    };

/** What a pass over a text finds: plain data, so that it can cross from a Web Worker to the page. */
export interface TextAnalysis {
  readonly lengths: TextLengths;
  readonly kinds: readonly KindCount[];
  readonly confusables: ConfusableReport;
  /** The UTF-16 offset where each grapheme cluster starts. */
  readonly starts: Uint32Array;
}

/** A text looked at: lengths and counts at once, the table and the visible text by page. */
export class TextInspection {
  readonly lengths: TextLengths;
  readonly kinds: readonly KindCount[];
  readonly confusables: ConfusableReport;
  readonly #starts: Uint32Array;
  readonly #lookalikes: ReadonlyMap<number, Lookalike>;

  constructor(
    readonly text: string,
    analysis: TextAnalysis,
  ) {
    this.lengths = analysis.lengths;
    this.kinds = analysis.kinds;
    this.confusables = analysis.confusables;
    this.#starts = analysis.starts;
    this.#lookalikes = new Map(
      analysis.confusables.lookalikes.map((found) => [found.offset, found]),
    );
  }

  /** The characters from number `from`, at most `count` of them. */
  rows(from: number, count: number): CharacterRow[] {
    const last = Math.min(from + count, this.#starts.length);
    const rows: CharacterRow[] = [];
    for (let index = from; index < last; index++) {
      const start = this.#starts[index] ?? 0;
      const end = this.#starts[index + 1] ?? this.text.length;
      rows.push(this.#row(index, start, end));
    }
    return rows;
  }

  /**
   * The text from UTF-16 offset `start` to `end`, with the invisible characters turned into
   * marks. The range moves by one unit rather than cut a surrogate pair or a CRLF, so that
   * consecutive pages leave nothing out and repeat nothing.
   */
  visible(start: number, end: number): VisibleSegment[] {
    const { text } = this;
    let from = Math.max(0, start);
    let to = Math.min(text.length, end);
    if (
      isLowSurrogateAt(text, from) ||
      (isLineFeedAt(text, from) && isCarriageReturnAt(text, from - 1))
    ) {
      from++;
    }
    if (
      (isHighSurrogateAt(text, to - 1) && isLowSurrogateAt(text, to)) ||
      (isCarriageReturnAt(text, to - 1) && isLineFeedAt(text, to))
    ) {
      to++;
    }
    const segments: VisibleSegment[] = [];
    let plain = '';
    const flush = (): void => {
      if (plain !== '') segments.push({ type: 'text', text: plain });
      plain = '';
    };
    for (let offset = from; offset < to;) {
      const codePoint = text.codePointAt(offset) ?? 0;
      const width = codePoint > 0xffff ? 2 : 1;
      let kind = kindOf(codePoint);
      if (kind === 'cr' && isLineFeedAt(text, offset + 1) && offset + 1 < to) {
        kind = 'crlf';
      }
      if (kind === undefined) {
        plain += text.slice(offset, offset + width);
        offset += width;
        continue;
      }
      flush();
      segments.push({
        type: 'mark',
        mark: kind === 'crlf' ? 'CRLF' : markOf(codePoint),
        kind,
        codePoint,
      });
      offset += kind === 'crlf' ? 2 : width;
      // A tab keeps its width and a line break keeps breaking the line, after the mark.
      if (kind === 'tab') plain += '\t';
      else if (KIND_INFO[kind].breaksLine) plain += '\n';
    }
    flush();
    return segments;
  }

  #row(index: number, start: number, end: number): CharacterRow {
    const cluster = this.text.slice(start, end);
    const parts: CharacterPart[] = [];
    let kind: CharacterKind | undefined;
    let lookalike: Lookalike | undefined;
    let offset = start;
    for (const character of cluster) {
      const codePoint = character.codePointAt(0) ?? 0;
      const partKind = kindOf(codePoint);
      kind ??= partKind;
      lookalike ??= this.#lookalikes.get(offset);
      parts.push({
        codePoint,
        hex: formatCodePoint(codePoint),
        character,
        name: nameOf(codePoint),
        category: categoryOf(codePoint),
        utf8: utf8Bytes(codePoint),
        utf16: utf16Units(codePoint),
        ...(partKind === undefined ? {} : { kind: partKind }),
      });
      offset += character.length;
    }
    if (cluster === '\r\n') kind = 'crlf';
    return {
      index,
      offset: start,
      text: cluster,
      parts,
      utf8: parts.flatMap((part) => part.utf8),
      utf16: parts.flatMap((part) => part.utf16),
      ...(kind === undefined ? {} : { kind }),
      ...(lookalike === undefined ? {} : { lookalike }),
    };
  }
}

function isHighSurrogateAt(text: string, index: number): boolean {
  const unit = text.charCodeAt(index);
  return unit >= 0xd800 && unit <= 0xdbff;
}

function isLowSurrogateAt(text: string, index: number): boolean {
  const unit = text.charCodeAt(index);
  return unit >= 0xdc00 && unit <= 0xdfff && isHighSurrogateAt(text, index - 1);
}

function isCarriageReturnAt(text: string, index: number): boolean {
  return text.charCodeAt(index) === 0x0d;
}

function isLineFeedAt(text: string, index: number): boolean {
  return text.charCodeAt(index) === 0x0a;
}

/** Looks at a text in one pass over its code points, so that a megabyte is quick to read. */
export class TextInspector {
  readonly #scanner = new ConfusableScanner();

  /** A text looked at, ready to be shown page by page. */
  inspect(text: string): TextInspection {
    return new TextInspection(text, this.analyse(text));
  }

  /** The one pass over the text: heavy for a big text, which is why a Web Worker runs it. */
  analyse(text: string): TextAnalysis {
    const counts = new Array<number>(KINDS.length).fill(0);
    let codePoints = 0;
    let utf8 = 0;
    const count = (kind: CharacterKind, by: number): void => {
      const index = KINDS.indexOf(kind);
      counts[index] = (counts[index] ?? 0) + by;
    };
    let previousWasCr = false;
    for (let offset = 0; offset < text.length; codePoints++) {
      const codePoint = text.codePointAt(offset) ?? 0;
      offset += codePoint > 0xffff ? 2 : 1;
      utf8 += utf8Length(codePoint);
      let kind = kindOf(codePoint);
      if (kind === 'lf' && previousWasCr) {
        // A CR LF pair is one line break of its own kind, not a CR and a LF.
        count('cr', -1);
        kind = 'crlf';
      }
      previousWasCr = kind === 'cr';
      if (kind !== undefined) count(kind, 1);
    }
    const starts = graphemeStarts(text);
    return {
      lengths: { graphemes: starts.length, codePoints, utf16Units: text.length, utf8Bytes: utf8 },
      kinds: KINDS.flatMap((kind, index) =>
        (counts[index] ?? 0) > 0 ? [{ kind, count: counts[index] ?? 0 }] : [],
      ),
      confusables: this.#scanner.scan(text),
      starts,
    };
  }
}
