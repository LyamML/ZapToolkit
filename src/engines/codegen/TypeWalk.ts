import type { ObjectShape, TypeRef } from './TypeModel';

/** A type with its `null` taken apart: `string | null` is a nullable `string`. */
export interface NullableType {
  readonly type: TypeRef;
  readonly nullable: boolean;
}

/**
 * Splits `null` off a type, for languages that write it as a mark (`String?`, `| None`,
 * a pointer). `null` alone is an unknown type that may be null.
 */
export function splitNull(type: TypeRef): NullableType {
  if (type.kind === 'null') {
    return { type: { kind: 'unknown' }, nullable: true };
  }
  if (type.kind !== 'union' || !type.members.some((member) => member.kind === 'null')) {
    return { type, nullable: false };
  }
  const others = type.members.filter((member) => member.kind !== 'null');
  const [only] = others;
  return {
    type: others.length === 1 && only !== undefined ? only : { kind: 'union', members: others },
    nullable: true,
  };
}

/** The shapes a type refers to directly, through arrays, dictionaries and unions. */
export function shapesIn(type: TypeRef): ObjectShape[] {
  switch (type.kind) {
    case 'object':
      return [type.shape];
    case 'array':
      return shapesIn(type.item);
    case 'map':
      return shapesIn(type.value);
    case 'union':
      return type.members.flatMap(shapesIn);
    default:
      return [];
  }
}

/**
 * The shapes, each one after the shapes it uses (Python, Go and Zod read a name only once it
 * is declared). A shape met again while it is being placed is part of a cycle: it keeps its
 * first place, and `cyclic` says so.
 */
export function dependencyOrder(shapes: readonly ObjectShape[]): {
  readonly order: readonly ObjectShape[];
  readonly cyclic: boolean;
} {
  const order: ObjectShape[] = [];
  const placing = new Set<ObjectShape>();
  const placed = new Set<ObjectShape>();
  let cyclic = false;
  const place = (shape: ObjectShape): void => {
    if (placed.has(shape)) return;
    if (placing.has(shape)) {
      cyclic = true;
      return;
    }
    placing.add(shape);
    for (const field of shape.fields) {
      for (const used of shapesIn(field.type)) place(used);
    }
    placing.delete(shape);
    placed.add(shape);
    order.push(shape);
  };
  shapes.forEach(place);
  return { order, cyclic };
}

/** Whether a type, or a type inside it (items, values, members), passes a test. */
export function someType(type: TypeRef, test: (type: TypeRef) => boolean): boolean {
  if (test(type)) return true;
  switch (type.kind) {
    case 'array':
      return someType(type.item, test);
    case 'map':
      return someType(type.value, test);
    case 'union':
      return type.members.some((member) => someType(member, test));
    default:
      return false;
  }
}
