/**
 * Keys a tool keeps in this browser at the user's request (a signature, D-058 § 5) start
 * with this prefix, so "Erase local data" (D-036) forgets them without knowing each tool.
 */
export const TOOL_DATA_PREFIX = 'zap.tool.';

/** Forgets every key a tool kept. */
export function clearToolData(storage: Storage): void {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(TOOL_DATA_PREFIX) === true) {
      keys.push(key);
    }
  }
  for (const key of keys) {
    storage.removeItem(key);
  }
}
