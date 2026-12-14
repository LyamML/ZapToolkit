/** The list with the item at `index` moved one place up (-1) or down (1); the ends stay put. */
export function movedBy<T>(list: readonly T[], index: number, offset: -1 | 1): readonly T[] {
  const target = index + offset;
  const item = list[index];
  const other = list[target];
  if (item === undefined || other === undefined) return list;
  const next = [...list];
  next[index] = other;
  next[target] = item;
  return next;
}

export function removedAt<T>(list: readonly T[], index: number): readonly T[] {
  return list.filter((_, position) => position !== index);
}

export function replacedAt<T>(list: readonly T[], index: number, item: T): readonly T[] {
  return list.map((existing, position) => (position === index ? item : existing));
}
