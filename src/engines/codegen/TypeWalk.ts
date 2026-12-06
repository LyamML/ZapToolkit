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

/**
 * The shapes a type refers to directly, through arrays, dictionaries, unions and the
 * arguments of a generic.
 */
export function shapesIn(type: TypeRef): ObjectShape[] {
  switch (type.kind) {
    case 'object':
      return [type.shape, ...(type.arguments ?? []).flatMap(shapesIn)];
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
    case 'object':
      return (type.arguments ?? []).some((argument) => someType(argument, test));
    default:
      return false;
  }
}

/** `<T, U>` after the name of a generic shape; nothing for any other. */
export function parameterList(shape: ObjectShape): string {
  const parameters = shape.parameters ?? [];
  return parameters.length === 0 ? '' : `<${parameters.join(', ')}>`;
}

/** `<User, number>` after the name of a generic in use, each type written by `text`. */
export function argumentList(
  given: readonly TypeRef[] | undefined,
  text: (type: TypeRef) => string,
): string {
  return given === undefined || given.length === 0 ? '' : `<${given.map(text).join(', ')}>`;
}

/**
 * The shapes a field holds by value: the object itself, or the object of a nullable type;
 * never through an array or a dictionary, which hold their items by reference anyway.
 */
export function heldShape(type: TypeRef): ObjectShape | undefined {
  const plain = splitNull(type).type;
  return plain.kind === 'object' ? plain.shape : undefined;
}

/**
 * Groups the shapes that reach each other through `edges` (Tarjan's strongly connected
 * components), each group numbered. A shape that reaches itself is in a group of its own
 * with `selfLoop`; two shapes that reach each other share a number. Linear in the shapes
 * and edges; iterative, so a long chain of shapes cannot overflow the stack.
 */
export function cycleGroups(
  shapes: readonly ObjectShape[],
  edges: (shape: ObjectShape) => readonly ObjectShape[],
): {
  readonly group: (shape: ObjectShape) => number;
  readonly cyclic: (shape: ObjectShape) => boolean;
} {
  const index = new Map<ObjectShape, number>();
  const low = new Map<ObjectShape, number>();
  const group = new Map<ObjectShape, number>();
  const sizes: number[] = [];
  const selfLoops = new Set<ObjectShape>();
  const stack: ObjectShape[] = [];
  const onStack = new Set<ObjectShape>();
  let counter = 0;
  for (const start of shapes) {
    if (index.has(start)) continue;
    const work: { shape: ObjectShape; next: readonly ObjectShape[]; at: number }[] = [];
    const open = (shape: ObjectShape): void => {
      index.set(shape, counter);
      low.set(shape, counter);
      counter += 1;
      stack.push(shape);
      onStack.add(shape);
      work.push({ shape, next: edges(shape), at: 0 });
    };
    open(start);
    while (work.length > 0) {
      const frame = work[work.length - 1];
      if (frame === undefined) break;
      const target = frame.next[frame.at];
      if (target !== undefined) {
        frame.at += 1;
        if (target === frame.shape) selfLoops.add(target);
        if (!index.has(target)) {
          open(target);
        } else if (onStack.has(target)) {
          low.set(frame.shape, Math.min(low.get(frame.shape) ?? 0, index.get(target) ?? 0));
        }
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent !== undefined) {
        low.set(parent.shape, Math.min(low.get(parent.shape) ?? 0, low.get(frame.shape) ?? 0));
      }
      if (low.get(frame.shape) === index.get(frame.shape)) {
        const number = sizes.length;
        let size = 0;
        let member: ObjectShape | undefined;
        do {
          member = stack.pop();
          if (member === undefined) break;
          onStack.delete(member);
          group.set(member, number);
          size += 1;
        } while (member !== frame.shape);
        sizes.push(size);
      }
    }
  }
  return {
    group: (shape) => group.get(shape) ?? -1,
    cyclic: (shape) => selfLoops.has(shape) || (sizes[group.get(shape) ?? -1] ?? 0) > 1,
  };
}
