import type { ContentOperand } from '../content/ContentOperand';
import { ContentTokenizer } from '../content/ContentTokenizer';

/** A range of codes of a given byte length (`begincodespacerange`). */
interface CodeSpace {
  readonly bytes: number;
  readonly low: number;
  readonly high: number;
}

/** A bfrange may not map more codes than this: a crafted CMap cannot fill the memory. */
const MAX_RANGE = 0x10000;
/** All the bfranges of a map together may not set more codes than this. */
const MAX_ENTRIES = 0x20000;

function codeOf(bytes: Uint8Array): number {
  let code = 0;
  for (const byte of bytes) {
    code = code * 256 + byte;
  }
  return code;
}

/** Text of UTF-16BE bytes, as ToUnicode CMaps write them. */
export function utf16(bytes: Uint8Array): string {
  let text = '';
  for (let index = 0; index + 1 < bytes.length; index += 2) {
    text += String.fromCharCode(((bytes[index] ?? 0) << 8) | (bytes[index + 1] ?? 0));
  }
  return text;
}

function stringsOf(operands: readonly ContentOperand[]): Uint8Array[] {
  return operands.flatMap((operand) => (operand.kind === 'string' ? [operand.bytes] : []));
}

/**
 * A ToUnicode CMap (ISO 32000-1, § 9.10.3): character codes of a font to their text. Read
 * with the content tokenizer, which already knows the PostScript-like syntax. Also gives the
 * codes of a text back (`codesOf`), so a replacement can reuse the glyphs of the font.
 */
export class ToUnicodeMap {
  private readonly toText = new Map<number, string>();
  private readonly spaces: CodeSpace[] = [];
  private reverse: Map<string, number> | undefined;
  /** Codes set so far by ranges, overlapping ones included. */
  private work = 0;

  private constructor() {}

  static parse(bytes: Uint8Array): ToUnicodeMap {
    const map = new ToUnicodeMap();
    for (const operation of ContentTokenizer.parse(bytes)) {
      const strings = stringsOf(operation.operands);
      if (operation.operator === 'endcodespacerange') {
        for (let index = 0; index + 1 < strings.length; index += 2) {
          const low = strings[index] ?? new Uint8Array();
          map.spaces.push({
            bytes: low.length,
            low: codeOf(low),
            high: codeOf(strings[index + 1] ?? low),
          });
        }
      } else if (operation.operator === 'endbfchar') {
        for (let index = 0; index + 1 < strings.length; index += 2) {
          map.toText.set(
            codeOf(strings[index] ?? new Uint8Array()),
            utf16(strings[index + 1] ?? new Uint8Array()),
          );
        }
      } else if (operation.operator === 'endbfrange') {
        map.readRanges(operation.operands);
      }
    }
    return map;
  }

  /** How many bytes the code starting at `offset` takes; 1 or 2 when the CMap does not say. */
  codeLength(bytes: Uint8Array, offset: number, fallback: number): number {
    if (this.spaces.length === 0) {
      return fallback;
    }
    for (let length = 1; length <= 4; length += 1) {
      const code = codeOf(bytes.subarray(offset, offset + length));
      if (
        this.spaces.some(
          (space) => space.bytes === length && code >= space.low && code <= space.high,
        )
      ) {
        return length;
      }
    }
    return fallback;
  }

  textOf(code: number): string | undefined {
    return this.toText.get(code);
  }

  /** The smallest code whose text is `text`, if the font has one. */
  codeOf(text: string): number | undefined {
    if (this.reverse === undefined) {
      this.reverse = new Map();
      const sorted = [...this.toText].sort(([a], [b]) => a - b);
      for (const [code, value] of sorted) {
        if (!this.reverse.has(value)) {
          this.reverse.set(value, code);
        }
      }
    }
    return this.reverse.get(text);
  }

  get size(): number {
    return this.toText.size;
  }

  private readRanges(operands: readonly ContentOperand[]): void {
    for (let index = 0; index + 2 < operands.length; index += 3) {
      const low = operands[index];
      const high = operands[index + 1];
      const target = operands[index + 2];
      if (low?.kind !== 'string' || high?.kind !== 'string' || target === undefined) {
        continue;
      }
      const first = codeOf(low.bytes);
      const last = Math.min(codeOf(high.bytes), first + MAX_RANGE);
      if (target.kind === 'array') {
        target.items.forEach((item, offset) => {
          if (item.kind === 'string' && first + offset <= last && this.work < MAX_ENTRIES) {
            this.toText.set(first + offset, utf16(item.bytes));
            this.work += 1;
          }
        });
      } else if (target.kind === 'string' && target.bytes.length >= 2) {
        const base = target.bytes;
        for (let code = first; code <= last && this.work < MAX_ENTRIES; code += 1) {
          this.work += 1;
          // Only the last character of the destination increases (§ 9.10.3).
          const text = utf16(base);
          const lastChar = text.charCodeAt(text.length - 1) + (code - first);
          this.toText.set(code, text.slice(0, -1) + String.fromCharCode(lastChar & 0xffff));
        }
      }
    }
  }
}
