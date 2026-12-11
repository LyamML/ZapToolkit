import { memberOf, type Sample } from './Sample';

/**
 * The node a JSON Pointer of the schema points at (`#/$defs/tool`, RFC 6901): `~1` is `/`,
 * `~0` is `~`, percent escapes decoded. Members are looked up in the entries, never as
 * properties of an object: `#/$defs/__proto__` finds the member of that name, or nothing.
 */
export function resolvePointer(root: Sample, pointer: string): Sample | undefined {
  const parts = pointer
    .replace(/^#\/?/, '')
    .split('/')
    .filter((part) => part !== '')
    .map((part) => decoded(part).replace(/~1/g, '/').replace(/~0/g, '~'));
  let node: Sample | undefined = root;
  for (const part of parts) {
    node =
      node?.kind === 'array'
        ? node.items[Number(part)]
        : node === undefined
          ? undefined
          : memberOf(node, part);
  }
  return node;
}

/** `%ZZ` is not an escape: kept as written, so the pointer finds nothing. */
function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
