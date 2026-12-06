import { describe, expect, it } from 'vitest';

import type { Field, ObjectShape } from './TypeModel';
import { cycleGroups, dependencyOrder, heldShape, shapesIn } from './TypeWalk';

function shape(name: string): { name: string; fields: Field[] } {
  return { name, fields: [] };
}

function link(from: { fields: Field[] }, key: string, to: ObjectShape, list = false): void {
  const object = { kind: 'object', shape: to } as const;
  from.fields.push({ key, type: list ? { kind: 'array', item: object } : object, optional: false });
}

const held = (owner: ObjectShape): ObjectShape[] =>
  owner.fields.flatMap((field) => heldShape(field.type) ?? []);

describe('cycleGroups', () => {
  it('finds a shape that holds itself', () => {
    const node = shape('Node');
    link(node, 'next', node);
    expect(cycleGroups([node], held).cyclic(node)).toBe(true);
  });

  it('puts two shapes that hold each other in one group, and leaves the others out', () => {
    const [a, b, c] = [shape('A'), shape('B'), shape('C')];
    link(a, 'b', b);
    link(b, 'a', a);
    link(a, 'c', c);
    const groups = cycleGroups([a, b, c], held);
    expect(groups.group(a)).toBe(groups.group(b));
    expect(groups.group(c)).not.toBe(groups.group(a));
    expect([a, b, c].map((each) => groups.cyclic(each))).toEqual([true, true, false]);
  });

  it('does not count a list as holding by value', () => {
    const node = shape('Node');
    link(node, 'children', node, true);
    expect(cycleGroups([node], held).cyclic(node)).toBe(false);
    expect(
      heldShape({ kind: 'union', members: [{ kind: 'object', shape: node }, { kind: 'null' }] }),
    ).toBe(node);
    expect(heldShape({ kind: 'string' })).toBeUndefined();
  });

  it('walks a chain of 10,000 shapes without overflowing the stack', () => {
    const chain = Array.from({ length: 10_000 }, (_, index) => shape(`S${String(index)}`));
    chain.forEach((each, index) => {
      const next = chain[index + 1];
      if (next !== undefined) link(each, 'next', next);
    });
    const first = chain[0];
    const last = chain[chain.length - 1];
    if (first === undefined || last === undefined) throw new Error('empty chain');
    link(last, 'first', first);
    const groups = cycleGroups(chain, held);
    expect(groups.cyclic(first)).toBe(true);
    expect(groups.group(first)).toBe(groups.group(last));
  });

  it('knows nothing of a shape it never saw', () => {
    expect(cycleGroups([], held).group(shape('X'))).toBe(-1);
  });
});

describe('dependencyOrder and shapesIn on cycles', () => {
  it('places each shape once and says the model is cyclic', () => {
    const [a, b] = [shape('A'), shape('B')];
    link(a, 'b', b, true);
    link(b, 'a', a);
    const { order, cyclic } = dependencyOrder([a, b]);
    expect(order.map((each) => each.name)).toEqual(['B', 'A']);
    expect(cyclic).toBe(true);
    expect(shapesIn({ kind: 'map', value: { kind: 'object', shape: a } })).toEqual([a]);
  });
});
