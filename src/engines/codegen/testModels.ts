import type { EnumType, Field, ObjectShape, TypeModel, TypeRef } from './TypeModel';

/** Test helper: a shape whose fields are filled after it exists, so that shapes may cycle. */
export function openShape(name: string): ObjectShape & { fields: Field[] } {
  return { name, fields: [] };
}

export function field(key: string, type: TypeRef, extra: Partial<Field> = {}): Field {
  return { key, type, optional: false, ...extra };
}

export const object = (shape: ObjectShape): TypeRef => ({ kind: 'object', shape });
export const nullable = (type: TypeRef): TypeRef => ({
  kind: 'union',
  members: [type, { kind: 'null' }],
});

/**
 * Test helper: a model as the Java reader gives it for an order, its lines and its status,
 * an order that holds its parent (a cycle), and two classes that hold each other.
 */
export function orderModel(): TypeModel {
  const status: EnumType = { name: 'Status', values: ['PENDING', 'PAID', 'in progress'] };
  const order = openShape('Order');
  const line = openShape('Line');
  const left = openShape('Left');
  const right = openShape('Right');
  order.fields.push(
    field('id', { kind: 'integer', range: 'int64' }),
    field('created_at', { kind: 'string', format: 'date-time' }, { sourceName: 'createdAt' }),
    field('customerEmail', { kind: 'string' }),
    field('status', { kind: 'enum', enumeration: status }),
    field('lines', { kind: 'array', item: object(line) }),
    field('note', nullable({ kind: 'string' })),
    field('parent', nullable(object(order))),
    field('address', { kind: 'unknown', reason: { kind: 'missing', name: 'Address' } }),
    field('left', object(left), { optional: true }),
  );
  line.fields.push(
    field('sku', { kind: 'string' }),
    field('quantity', { kind: 'integer', range: 'int16' }),
    field('unitPrice', { kind: 'number', precision: 'decimal' }),
    field('ratio', { kind: 'number', precision: 'single' }),
    field('flag', { kind: 'integer', range: 'int8' }),
  );
  left.fields.push(field('right', object(right)));
  right.fields.push(field('left', nullable(object(left))));
  return {
    root: object(order),
    shapes: [order, line, left, right],
    enums: [status],
    rootName: 'Order',
  };
}
