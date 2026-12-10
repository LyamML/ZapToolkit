import { isHidden } from '../../codegen/LiteralEscaper';
import type {
  JsonArray,
  JsonBoolean,
  JsonMember,
  JsonNode,
  JsonNull,
  JsonNumber,
  JsonObject,
  JsonString,
} from '../../json/JsonNode';

/**
 * The tree every reader builds and every writer reads: the `JsonNode` of the JSON workshop
 * (spec § 2.2, § 6.1). Objects keep their members in an ordered list, never in a JavaScript
 * object indexed by the document's keys, so `__proto__` stays an ordinary key; numbers keep
 * their text, so `12345678901234567890` and `1.0` come out as they went in. Nodes built here
 * have no place in a text (`offset` and `length` are 0).
 */
export type ValueNode = JsonNode;

/** Any hidden character: a fast test before the slower walk over each character. */
const MAYBE_HIDDEN =
  // eslint-disable-next-line no-misleading-character-class -- each mark is tested on its own, on purpose
  /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}\u{34f}\u{115f}\u{1160}\u{17b4}\u{17b5}\u{180b}-\u{180f}\u{3164}\u{fe00}-\u{fe0f}\u{ffa0}\u{e0100}-\u{e01ef}]/u;

/** `\uXXXX` for each UTF-16 half of a character. */
export function utf16Escape(char: string): string {
  let out = '';
  for (let index = 0; index < char.length; index += 1) {
    out += `\\u${char.charCodeAt(index).toString(16).padStart(4, '0')}`;
  }
  return out;
}

/**
 * Whether a text holds a character that cannot be seen: a control, a bidi or zero-width mark,
 * a space other than the plain one. Writers escape them where their format allows it
 * (spec § 5, "Trojan Source").
 */
export function hasHidden(text: string): boolean {
  if (!MAYBE_HIDDEN.test(text)) {
    return false;
  }
  for (const char of text) {
    if (isHidden(char)) {
      return true;
    }
  }
  return false;
}

/**
 * A JSON string literal for a text: quotes, backslashes and controls escaped as
 * `JSON.stringify` does, and every hidden character (bidi marks, zero-width characters,
 * line separators) written `\uXXXX`. Accents stay readable.
 */
export function encodeJsonString(value: string): string {
  const literal = JSON.stringify(value);
  if (!hasHidden(literal)) {
    return literal;
  }
  let out = '';
  for (const char of literal) {
    out += char !== ' ' && isHidden(char) ? utf16Escape(char) : char;
  }
  return out;
}

export function stringValue(value: string): JsonString {
  return { kind: 'string', value, raw: encodeJsonString(value), offset: 0, length: 0 };
}

/** @param raw a number written as JSON allows it: never a float that was rounded. */
export function numberValue(raw: string): JsonNumber {
  return { kind: 'number', raw, offset: 0, length: 0 };
}

export function booleanValue(value: boolean): JsonBoolean {
  return { kind: 'boolean', value, offset: 0, length: 0 };
}

export function nullValue(): JsonNull {
  return { kind: 'null', offset: 0, length: 0 };
}

export function arrayValue(items: readonly ValueNode[]): JsonArray {
  return { kind: 'array', items, offset: 0, length: 0 };
}

export function member(key: string, value: ValueNode): JsonMember {
  return { key, keyOffset: 0, value };
}

export function objectValue(entries: readonly JsonMember[]): JsonObject {
  return { kind: 'object', entries, offset: 0, length: 0 };
}

/** One step of a path: a key or an index. */
export type PathStep = string | number;

/**
 * A path as the messages show it: `tools[2].name`. A key that is not a plain word is
 * quoted (`["a b"]`), so a key can never pretend to be a step.
 */
export function pathText(path: readonly PathStep[]): string {
  let out = '';
  for (const step of path) {
    if (typeof step === 'number') {
      out += `[${String(step)}]`;
    } else if (/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(step)) {
      out += out === '' ? step : `.${step}`;
    } else {
      out += `[${encodeJsonString(step)}]`;
    }
  }
  return out;
}

/** How deep containers nest: a plain value is 0, `[1]` is 1. Iterative, never overflows. */
export function treeDepth(root: ValueNode): number {
  let deepest = 0;
  const stack: [ValueNode, number][] = [[root, 0]];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    const [node, depth] = next;
    if (node.kind === 'object') {
      deepest = Math.max(deepest, depth + 1);
      for (const entry of node.entries) stack.push([entry.value, depth + 1]);
    } else if (node.kind === 'array') {
      deepest = Math.max(deepest, depth + 1);
      for (const item of node.items) stack.push([item, depth + 1]);
    }
  }
  return deepest;
}

/**
 * The same tree with the duplicate keys of each object merged: the last value wins, at the
 * place of the first key, as `JSON.parse` does (spec A8). Gives the keys found twice.
 */
export function withoutDuplicateKeys(root: ValueNode): {
  readonly tree: ValueNode;
  readonly duplicates: readonly string[];
} {
  const duplicates: string[] = [];
  const visit = (node: ValueNode): ValueNode => {
    if (node.kind === 'array') {
      return { ...node, items: node.items.map(visit) };
    }
    if (node.kind !== 'object') {
      return node;
    }
    const positions = new Map<string, number>();
    const entries: JsonMember[] = [];
    for (const entry of node.entries) {
      const value = visit(entry.value);
      const at = positions.get(entry.key);
      if (at === undefined) {
        positions.set(entry.key, entries.length);
        entries.push({ ...entry, value });
      } else {
        duplicates.push(entry.key);
        entries[at] = { ...entry, value };
      }
    }
    return { ...node, entries };
  };
  const tree = visit(root);
  return { tree, duplicates };
}
