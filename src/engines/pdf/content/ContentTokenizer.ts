import type { ContentOperand, ContentOperation } from './ContentOperand';

/** Arrays and dictionaries nested deeper than this are refused: a crafted stream cannot blow the stack. */
const MAX_NESTING = 32;
/** A stream with more operations than this is refused (about 40 Mo of operators). */
const MAX_OPERATIONS = 2_000_000;

const Char = {
  Nul: 0x00,
  Tab: 0x09,
  LineFeed: 0x0a,
  FormFeed: 0x0c,
  Return: 0x0d,
  Space: 0x20,
  Hash: 0x23,
  Percent: 0x25,
  OpenParen: 0x28,
  CloseParen: 0x29,
  Slash: 0x2f,
  Less: 0x3c,
  Greater: 0x3e,
  OpenBracket: 0x5b,
  Backslash: 0x5c,
  CloseBracket: 0x5d,
  OpenBrace: 0x7b,
  CloseBrace: 0x7d,
} as const;

/** Raised on a content stream the tokenizer cannot read safely. */
export class ContentSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentSyntaxError';
  }
}

export function isWhite(byte: number): boolean {
  return (
    byte === Char.Space ||
    byte === Char.LineFeed ||
    byte === Char.Return ||
    byte === Char.Tab ||
    byte === Char.FormFeed ||
    byte === Char.Nul
  );
}

export function isDelimiter(byte: number): boolean {
  return (
    byte === Char.OpenParen ||
    byte === Char.CloseParen ||
    byte === Char.Less ||
    byte === Char.Greater ||
    byte === Char.OpenBracket ||
    byte === Char.CloseBracket ||
    byte === Char.OpenBrace ||
    byte === Char.CloseBrace ||
    byte === Char.Slash ||
    byte === Char.Percent
  );
}

function hexValue(byte: number): number {
  if (byte >= 0x30 && byte <= 0x39) {
    return byte - 0x30;
  }
  const lower = byte | 0x20;
  if (lower >= 0x61 && lower <= 0x66) {
    return lower - 0x61 + 10;
  }
  return -1;
}

function literalOf(keyword: string): ContentOperand | undefined {
  if (keyword === 'true' || keyword === 'false') {
    return { kind: 'bool', value: keyword === 'true' };
  }
  return keyword === 'null' ? { kind: 'null' } : undefined;
}

type Frame =
  | { readonly kind: 'array'; readonly items: ContentOperand[] }
  | { readonly kind: 'dict'; readonly items: ContentOperand[] };

/**
 * Splits a decoded PDF content stream into operations (ISO 32000-1, § 7.8.2): operands, then
 * their operator. Iterative, with a nesting limit, so a crafted stream cannot exhaust the
 * stack; inline images are kept as raw bytes. No dependency, no `eval`.
 */
export class ContentTokenizer {
  private position = 0;

  private constructor(private readonly bytes: Uint8Array) {}

  static parse(bytes: Uint8Array): ContentOperation[] {
    return new ContentTokenizer(bytes).operations();
  }

  private operations(): ContentOperation[] {
    const result: ContentOperation[] = [];
    let operands: ContentOperand[] = [];
    const stack: Frame[] = [];
    for (;;) {
      this.skipSpaceAndComments();
      if (this.position >= this.bytes.length) {
        break;
      }
      const byte = this.peek();
      if (byte === Char.OpenBracket) {
        this.position += 1;
        this.push(stack, { kind: 'array', items: [] });
        continue;
      }
      if (byte === Char.Less && this.bytes[this.position + 1] === Char.Less) {
        this.position += 2;
        this.push(stack, { kind: 'dict', items: [] });
        continue;
      }
      if (byte === Char.CloseBracket || (byte === Char.Greater && this.isDictEnd())) {
        this.position += byte === Char.CloseBracket ? 1 : 2;
        const frame = stack.pop();
        if (frame === undefined || (frame.kind === 'array') !== (byte === Char.CloseBracket)) {
          throw new ContentSyntaxError('Unbalanced array or dictionary');
        }
        this.add(stack, operands, this.close(frame));
        continue;
      }
      const operand = this.readOperand();
      if (operand !== undefined) {
        this.add(stack, operands, operand);
        continue;
      }
      const keyword = this.readKeyword();
      const literal = literalOf(keyword);
      if (literal !== undefined) {
        this.add(stack, operands, literal);
        continue;
      }
      if (stack.length > 0) {
        throw new ContentSyntaxError(`Operator ${keyword} inside an array or a dictionary`);
      }
      if (keyword === 'BI') {
        result.push(this.inlineImage());
      } else {
        result.push({ operator: keyword, operands });
      }
      if (result.length > MAX_OPERATIONS) {
        throw new ContentSyntaxError('Too many operations');
      }
      operands = [];
    }
    if (stack.length > 0) {
      throw new ContentSyntaxError('Unclosed array or dictionary');
    }
    return result;
  }

  private push(stack: Frame[], frame: Frame): void {
    if (stack.length >= MAX_NESTING) {
      throw new ContentSyntaxError('Nested too deeply');
    }
    stack.push(frame);
  }

  private add(stack: Frame[], operands: ContentOperand[], operand: ContentOperand): void {
    const top = stack.at(-1);
    if (top === undefined) {
      operands.push(operand);
    } else {
      top.items.push(operand);
    }
  }

  private close(frame: Frame): ContentOperand {
    if (frame.kind === 'array') {
      return { kind: 'array', items: frame.items };
    }
    const entries: [string, ContentOperand][] = [];
    for (let index = 0; index + 1 < frame.items.length; index += 2) {
      const key = frame.items[index];
      const value = frame.items[index + 1];
      if (key?.kind !== 'name' || value === undefined) {
        throw new ContentSyntaxError('Dictionary key is not a name');
      }
      entries.push([key.value, value]);
    }
    return { kind: 'dict', entries };
  }

  private isDictEnd(): boolean {
    return this.bytes[this.position + 1] === Char.Greater;
  }

  private peek(): number {
    return this.bytes[this.position] ?? -1;
  }

  private skipSpaceAndComments(): void {
    while (this.position < this.bytes.length) {
      const byte = this.peek();
      if (isWhite(byte)) {
        this.position += 1;
      } else if (byte === Char.Percent) {
        while (
          this.position < this.bytes.length &&
          this.peek() !== Char.LineFeed &&
          this.peek() !== Char.Return
        ) {
          this.position += 1;
        }
      } else {
        return;
      }
    }
  }

  /** A string, a name or a number; `undefined` when a keyword comes next. */
  private readOperand(): ContentOperand | undefined {
    const byte = this.peek();
    if (byte === Char.OpenParen) {
      return { kind: 'string', bytes: this.readLiteralString(), hex: false };
    }
    if (byte === Char.Less) {
      return { kind: 'string', bytes: this.readHexString(), hex: true };
    }
    if (byte === Char.Slash) {
      this.position += 1;
      return { kind: 'name', value: this.readName() };
    }
    if ((byte >= 0x30 && byte <= 0x39) || byte === 0x2b || byte === 0x2d || byte === 0x2e) {
      const raw = this.readRegular();
      const value = Number(raw);
      if (raw === '' || !Number.isFinite(value)) {
        // Malformed numbers ("--1", "1.2.3") read as 0, as most readers do.
        return { kind: 'number', value: 0, raw: '0' };
      }
      return { kind: 'number', value, raw };
    }
    return undefined;
  }

  private readKeyword(): string {
    const keyword = this.readRegular();
    if (keyword === '') {
      // A stray delimiter: skip it rather than loop forever.
      this.position += 1;
      return this.readKeyword();
    }
    return keyword;
  }

  /** Reads regular characters up to the next white space or delimiter. */
  private readRegular(): string {
    const start = this.position;
    while (this.position < this.bytes.length) {
      const byte = this.peek();
      if (isWhite(byte) || isDelimiter(byte)) {
        break;
      }
      this.position += 1;
    }
    return String.fromCharCode(...this.bytes.subarray(start, this.position));
  }

  private readName(): string {
    const start = this.position;
    while (this.position < this.bytes.length) {
      const byte = this.peek();
      if (isWhite(byte) || isDelimiter(byte)) {
        break;
      }
      this.position += 1;
    }
    const raw = this.bytes.subarray(start, this.position);
    let text = '';
    for (let index = 0; index < raw.length; index += 1) {
      const byte = raw[index] ?? 0;
      if (byte === Char.Hash && index + 2 < raw.length) {
        const high = hexValue(raw[index + 1] ?? 0);
        const low = hexValue(raw[index + 2] ?? 0);
        if (high >= 0 && low >= 0) {
          text += String.fromCharCode(high * 16 + low);
          index += 2;
          continue;
        }
      }
      text += String.fromCharCode(byte);
    }
    return text;
  }

  private readLiteralString(): Uint8Array {
    this.position += 1;
    const out: number[] = [];
    let depth = 1;
    while (this.position < this.bytes.length) {
      const byte = this.peek();
      this.position += 1;
      if (byte === Char.Backslash) {
        this.readEscape(out);
        continue;
      }
      if (byte === Char.OpenParen) {
        depth += 1;
      } else if (byte === Char.CloseParen) {
        depth -= 1;
        if (depth === 0) {
          return Uint8Array.from(out);
        }
      }
      out.push(byte);
    }
    throw new ContentSyntaxError('Unterminated string');
  }

  private readEscape(out: number[]): void {
    const next = this.peek();
    this.position += 1;
    const simple: Readonly<Record<number, number>> = {
      0x6e: Char.LineFeed,
      0x72: Char.Return,
      0x74: Char.Tab,
      0x62: 0x08,
      0x66: Char.FormFeed,
      [Char.OpenParen]: Char.OpenParen,
      [Char.CloseParen]: Char.CloseParen,
      [Char.Backslash]: Char.Backslash,
    };
    const mapped = simple[next];
    if (mapped !== undefined) {
      out.push(mapped);
      return;
    }
    if (next >= 0x30 && next <= 0x37) {
      let value = next - 0x30;
      for (let digits = 1; digits < 3; digits += 1) {
        const digit = this.peek();
        if (digit < 0x30 || digit > 0x37) {
          break;
        }
        value = value * 8 + (digit - 0x30);
        this.position += 1;
      }
      out.push(value & 0xff);
      return;
    }
    if (next === Char.Return) {
      // Line continuation: the end of line is not part of the string.
      if (this.peek() === Char.LineFeed) {
        this.position += 1;
      }
      return;
    }
    if (next === Char.LineFeed) {
      return;
    }
    // An unknown escape: the backslash is ignored.
    if (next >= 0) {
      out.push(next);
    }
  }

  private readHexString(): Uint8Array {
    this.position += 1;
    const out: number[] = [];
    let high = -1;
    while (this.position < this.bytes.length) {
      const byte = this.peek();
      this.position += 1;
      if (byte === Char.Greater) {
        if (high >= 0) {
          out.push(high * 16);
        }
        return Uint8Array.from(out);
      }
      const value = hexValue(byte);
      if (value < 0) {
        continue;
      }
      if (high < 0) {
        high = value;
      } else {
        out.push(high * 16 + value);
        high = -1;
      }
    }
    throw new ContentSyntaxError('Unterminated hex string');
  }

  /** `BI key value … ID data EI`: the dictionary as operands, the data as raw bytes. */
  private inlineImage(): ContentOperation {
    const operands: ContentOperand[] = [];
    for (;;) {
      this.skipSpaceAndComments();
      if (this.position >= this.bytes.length) {
        throw new ContentSyntaxError('Unterminated inline image');
      }
      const operand = this.readOperand();
      if (operand !== undefined) {
        operands.push(operand);
        continue;
      }
      if (this.peek() === Char.OpenBracket) {
        operands.push(this.readFlatArray());
        continue;
      }
      const keyword = this.readKeyword();
      if (keyword === 'ID') {
        break;
      }
      operands.push(literalOf(keyword) ?? { kind: 'name', value: keyword });
    }
    // One white-space character separates ID from the data.
    this.position += 1;
    const start = this.position;
    while (this.position < this.bytes.length) {
      if (
        this.peek() === 0x45 &&
        this.bytes[this.position + 1] === 0x49 &&
        isWhite(this.bytes[this.position - 1] ?? Char.Space) &&
        (this.position + 2 >= this.bytes.length || isWhite(this.bytes[this.position + 2] ?? 0))
      ) {
        const data = this.bytes.slice(start, Math.max(start, this.position - 1));
        this.position += 2;
        return { operator: 'BI', operands, inlineData: data };
      }
      this.position += 1;
    }
    throw new ContentSyntaxError('Inline image without EI');
  }

  /** An array of plain values, as found in an inline image dictionary (`/D [1 0]`). */
  private readFlatArray(): ContentOperand {
    this.position += 1;
    const items: ContentOperand[] = [];
    for (;;) {
      this.skipSpaceAndComments();
      if (this.position >= this.bytes.length) {
        throw new ContentSyntaxError('Unterminated array');
      }
      if (this.peek() === Char.CloseBracket) {
        this.position += 1;
        return { kind: 'array', items };
      }
      const operand = this.readOperand();
      const keyword = operand === undefined ? this.readKeyword() : '';
      items.push(operand ?? literalOf(keyword) ?? { kind: 'name', value: keyword });
    }
  }
}
