import { useEffect, useState } from 'react';

import type { TemporalApi, TemporalProvider } from '../engines/dates/TemporalProvider';

/**
 * Temporal for a page: the browser's at once, else the polyfill once loaded; `failed` when
 * it cannot load (offline before the first visit). `undefined` while it loads.
 */
export function useTemporal(provider: TemporalProvider): TemporalApi | 'failed' | undefined {
  const [temporal, setTemporal] = useState<TemporalApi | 'failed' | undefined>(() =>
    provider.peek(),
  );
  useEffect(() => {
    if (temporal !== undefined) return;
    let live = true;
    provider.load().then(
      (loaded) => {
        if (live) setTemporal(loaded);
      },
      () => {
        if (live) setTemporal('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [temporal, provider]);
  return temporal;
}
