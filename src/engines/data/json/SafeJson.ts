import type { JsonNode } from '../../json/JsonNode';
import { encodeJsonString } from '../model/ValueTree';

/**
 * The tree with every string and key written again from its value: the source's own escapes
 * are dropped and the hidden characters (bidi marks, zero-width ones) come out as `\u`
 * escapes (spec § 5). Numbers keep their text.
 */
export function safeJsonTree(node: JsonNode): JsonNode {
  switch (node.kind) {
    case 'object':
      return {
        ...node,
        entries: node.entries.map((entry) => ({
          key: entry.key,
          keyRaw: encodeJsonString(entry.key),
          keyOffset: entry.keyOffset,
          value: safeJsonTree(entry.value),
        })),
      };
    case 'array':
      return { ...node, items: node.items.map(safeJsonTree) };
    case 'string':
      return { ...node, raw: encodeJsonString(node.value) };
    default:
      return node;
  }
}
