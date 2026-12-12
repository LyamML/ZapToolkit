import { memberOf, type Sample, type SampleObject } from './Sample';

/**
 * The nodes the JSON Pointers of one schema point at (`#/$defs/tool`, RFC 6901): `~1` is
 * `/`, `~0` is `~`, percent escapes decoded. Members are looked up in the entries, never as
 * properties of an object: `#/$defs/__proto__` finds the member of that name, or nothing.
 * Each object walked through is indexed once and each pointer resolved once, so a schema
 * of thousands of `$ref` to thousands of definitions is read in linear time.
 */
export class SchemaPointers {
  private readonly indexes = new Map<SampleObject, ReadonlyMap<string, Sample>>();
  private readonly found = new Map<string, Sample | undefined>();

  constructor(private readonly root: Sample) {}

  resolve(pointer: string): Sample | undefined {
    if (this.found.has(pointer)) return this.found.get(pointer);
    const parts = pointer
      .replace(/^#\/?/, '')
      .split('/')
      .filter((part) => part !== '')
      .map((part) => (/[%~]/.test(part) ? pointerSegment(part) : part));
    let node: Sample | undefined = this.root;
    for (const part of parts) {
      if (node === undefined) break;
      node =
        node.kind === 'array'
          ? node.items[Number(part)]
          : node.kind === 'object'
            ? this.indexOf(node).get(part)
            : undefined;
    }
    this.found.set(pointer, node);
    return node;
  }

  /** The members of an object by key, the last one for a key written twice (`memberOf`). */
  private indexOf(node: SampleObject): ReadonlyMap<string, Sample> {
    const known = this.indexes.get(node);
    if (known !== undefined) return known;
    const index = new Map<string, Sample>();
    for (const { key, value } of node.entries) index.set(key, value);
    this.indexes.set(node, index);
    return index;
  }
}

/** The node one pointer points at, for a single lookup. */
export function resolvePointer(root: Sample, pointer: string): Sample | undefined {
  return new SchemaPointers(root).resolve(pointer);
}

/**
 * The value a schema writes itself (spec 2.3 and 2.5): `examples[0]`, else `default`, else
 * `const`, else the first `enum` value. Shared by the workshop's example and the converter.
 */
export function givenValue(schema: Sample): Sample | undefined {
  const examples = memberOf(schema, 'examples');
  const enumeration = memberOf(schema, 'enum');
  return (
    (examples?.kind === 'array' ? examples.items[0] : undefined) ??
    memberOf(schema, 'default') ??
    memberOf(schema, 'const') ??
    (enumeration?.kind === 'array' ? enumeration.items[0] : undefined)
  );
}

/**
 * A segment of a pointer with its escapes read (`a~1b` is `a/b`); `%ZZ` is no escape: kept
 * as written, found nowhere.
 */
export function pointerSegment(part: string): string {
  let text = part;
  try {
    text = decodeURIComponent(part);
  } catch {
    // Kept as written.
  }
  return text.replace(/~1/g, '/').replace(/~0/g, '~');
}
