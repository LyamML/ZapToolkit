import { num, op, type ContentOperand, type ContentOperation } from './ContentOperand';
import type { PlacedGlyph } from './ContentInterpreter';

/** The removed glyphs of one string of a text operator, by byte offset. */
type Removals = ReadonlyMap<number, PlacedGlyph>;

function pushNumber(items: ContentOperand[], value: number): void {
  const last = items.at(-1);
  if (last?.kind === 'number') {
    items[items.length - 1] = num(last.value + value);
  } else {
    items.push(num(value));
  }
}

/** A string with some of its codes taken out; each gap keeps the advance of what it held. */
function cutString(
  items: ContentOperand[],
  bytes: Uint8Array,
  hex: boolean,
  removals: Removals | undefined,
): void {
  if (removals === undefined || removals.size === 0) {
    items.push({ kind: 'string', bytes, hex });
    return;
  }
  let kept: number[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    const removed = removals.get(offset);
    if (removed === undefined) {
      kept.push(bytes[offset] ?? 0);
      offset += 1;
      continue;
    }
    if (kept.length > 0) {
      items.push({ kind: 'string', bytes: Uint8Array.from(kept), hex });
      kept = [];
    }
    pushNumber(items, removed.tjAdjust);
    offset = Math.max(removed.end, offset + 1);
  }
  if (kept.length > 0) {
    items.push({ kind: 'string', bytes: Uint8Array.from(kept), hex });
  }
}

/**
 * Takes glyphs out of the text operators of one content stream (spec § 4.4, step 3): their
 * codes leave the strings, and a `TJ` number of the same advance takes their place, so the
 * glyphs after them do not move. The rest of the stream is untouched.
 */
export function removeGlyphs(
  operations: readonly ContentOperation[],
  glyphs: readonly PlacedGlyph[],
): ContentOperation[] {
  const byOperation = new Map<number, Map<number, Map<number, PlacedGlyph>>>();
  for (const glyph of glyphs) {
    const items = byOperation.get(glyph.op) ?? new Map<number, Map<number, PlacedGlyph>>();
    const removals = items.get(glyph.item) ?? new Map<number, PlacedGlyph>();
    removals.set(glyph.start, glyph);
    items.set(glyph.item, removals);
    byOperation.set(glyph.op, items);
  }
  const result: ContentOperation[] = [];
  operations.forEach((operation, index) => {
    const removals = byOperation.get(index);
    if (removals === undefined) {
      result.push(operation);
      return;
    }
    const items: ContentOperand[] = [];
    const { operator, operands } = operation;
    const shown =
      operator === 'TJ' || operator === 'Tj' || operator === "'" ? operands[0] : operands[2];
    if (shown?.kind === 'array') {
      shown.items.forEach((item, itemIndex) => {
        if (item.kind === 'string') {
          cutString(items, item.bytes, item.hex, removals.get(itemIndex));
        } else if (item.kind === 'number') {
          pushNumber(items, item.value);
        }
      });
    } else if (shown?.kind === 'string') {
      cutString(items, shown.bytes, shown.hex, removals.get(0));
    }
    if (operator === '"') {
      result.push(op('Tw', operands[0] ?? num(0)), op('Tc', operands[1] ?? num(0)));
    }
    if (operator === '"' || operator === "'") {
      result.push(op('T*'));
    }
    result.push(op('TJ', { kind: 'array', items }));
  });
  return result;
}
