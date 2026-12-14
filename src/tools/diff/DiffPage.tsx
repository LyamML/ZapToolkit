import { useEffect, useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { DiffWorkerClient, DiffWorkerError } from '../../workers/DiffWorkerClient';
import { modeOf } from './aliases';
import { Diff } from './Diff';
import { DiffSession, type DiffRequester } from './DiffSession';

/** Without Web Workers nothing is compared: every request says so. */
const NO_WORKER: DiffRequester & { dispose(): void } = {
  request: () => Promise.reject(new DiffWorkerError({ code: 'no-worker' })),
  dispose: () => undefined,
};

/**
 * Wires the diff checker to its worker and the clipboard. When the page closes, the worker
 * ends and the texts with it.
 */
export default function DiffPage({ alias }: ToolPageProps): React.JSX.Element {
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first comparison.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? DiffWorkerClient.forBrowser() : NO_WORKER;
    return {
      worker,
      session: new DiffSession(worker, modeOf(alias.preset)),
      closing: undefined as ReturnType<typeof setTimeout> | undefined,
    };
  });

  // Closed a moment later: React's development check mounts the page twice in a row.
  useEffect(() => {
    clearTimeout(wiring.closing);
    return () => {
      wiring.closing = setTimeout(() => {
        wiring.session.dispose();
        wiring.worker.dispose();
      }, 0);
    };
  }, [wiring]);

  return <Diff session={wiring.session} clipboard={navigator.clipboard} />;
}
