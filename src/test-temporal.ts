// The package's main entry hands back the native Temporal when there is one.
import { Temporal as polyfill } from 'temporal-polyfill/implementation';

/**
 * The Temporal implementations the date engine is tested with: the runtime's own when it
 * has one (Node 26, Chromium), and always the polyfill that Safari and Node 24 get.
 */
const runtime = (globalThis as { Temporal?: typeof Temporal }).Temporal;

export const TEMPORAL_IMPLEMENTATIONS: readonly {
  readonly name: string;
  readonly api: typeof Temporal;
}[] = [
  ...(runtime !== undefined && runtime !== polyfill ? [{ name: 'native', api: runtime }] : []),
  { name: 'polyfill', api: polyfill },
];
