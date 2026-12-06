import type { ContentOperand, ContentOperation } from './ContentOperand';
import { isDelimiter, isWhite } from './ContentTokenizer';

const HEX = '0123456789ABCDEF';

/** A number as PDF writes it: no exponent, at most 4 decimals, no trailing zeros. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const rounded = Math.round(value * 10_000) / 10_000;
  if (Object.is(rounded, -0) || rounded === 0) {
    return '0';
  }
  return rounded.toFixed(4).replace(/\.?0+$/, '');
}

function writeName(value: string): string {
  let out = '/';
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index) & 0xff;
    if (code < 0x21 || code > 0x7e || code === 0x23 || isDelimiter(code) || isWhite(code)) {
      out += `#${HEX[code >> 4] ?? '0'}${HEX[code & 15] ?? '0'}`;
    } else {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function writeString(bytes: Uint8Array, hex: boolean): string {
  if (hex) {
    let out = '<';
    for (const byte of bytes) {
      out += (HEX[byte >> 4] ?? '0') + (HEX[byte & 15] ?? '0');
    }
    return `${out}>`;
  }
  let out = '(';
  for (const byte of bytes) {
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += `\\${String.fromCharCode(byte)}`;
    } else if (byte === 0x0a) {
      out += '\\n';
    } else if (byte === 0x0d) {
      out += '\\r';
    } else {
      out += String.fromCharCode(byte);
    }
  }
  return `${out})`;
}

function writeOperand(operand: ContentOperand): string {
  switch (operand.kind) {
    case 'number':
      return operand.raw ?? formatNumber(operand.value);
    case 'string':
      return writeString(operand.bytes, operand.hex);
    case 'name':
      return writeName(operand.value);
    case 'bool':
      return operand.value ? 'true' : 'false';
    case 'null':
      return 'null';
    case 'array':
      return `[${operand.items.map(writeOperand).join(' ')}]`;
    case 'dict':
      return `<<${operand.entries.map(([key, value]) => `${writeName(key)} ${writeOperand(value)}`).join(' ')}>>`;
  }
}

/** Turns a text of byte-sized characters into bytes. */
function latin1(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index) & 0xff;
  }
  return bytes;
}

/**
 * Writes operations back into a content stream, one per line. Inline image data is copied
 * byte for byte. The output reads back to the same operations (`ContentTokenizer`).
 */
export const ContentWriter = {
  write(operations: readonly ContentOperation[]): Uint8Array {
    const chunks: Uint8Array[] = [];
    let total = 0;
    const add = (chunk: Uint8Array): void => {
      chunks.push(chunk);
      total += chunk.length;
    };
    for (const operation of operations) {
      const head = operation.operands.map(writeOperand).join(' ');
      if (operation.operator === 'BI') {
        add(latin1(`BI ${head} ID `));
        add(operation.inlineData ?? new Uint8Array());
        add(latin1('\nEI\n'));
        continue;
      }
      add(latin1(head === '' ? `${operation.operator}\n` : `${head} ${operation.operator}\n`));
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  },
};
