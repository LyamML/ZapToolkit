import { useEffect, useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { EncodingWorkerClient, EncodingWorkerError } from '../../workers/EncodingWorkerClient';
import { DEFAULT_START, presetOf } from './aliases';
import { Encoder } from './Encoder';
import { EncoderSession, type EncodingRequester } from './EncoderSession';

/** Without Web Workers nothing is computed: every request says so (E10). */
const NO_WORKER: EncodingRequester & { dispose(): void } = {
  request: () => Promise.reject(new EncodingWorkerError({ code: 'no-worker' })),
  dispose: () => undefined,
};

/**
 * Wires the tool to its worker. The page opens on the example of its address; when it closes,
 * the worker ends and its memory with it (spec § 5).
 */
export default function EncoderPage({ alias }: ToolPageProps): React.JSX.Element {
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first request, made by the effect below.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? EncodingWorkerClient.forBrowser() : NO_WORKER;
    const session = new EncoderSession(worker, presetOf(alias.preset) ?? DEFAULT_START);
    return {
      worker,
      session,
      closing: undefined as ReturnType<typeof setTimeout> | undefined,
    };
  });

  // Closed a moment later: React's development check mounts the page twice in a row.
  useEffect(() => {
    clearTimeout(wiring.closing);
    wiring.session.start();
    return () => {
      wiring.closing = setTimeout(() => {
        wiring.session.dispose();
        wiring.worker.dispose();
      }, 0);
    };
  }, [wiring]);

  return <Encoder alias={alias} session={wiring.session} />;
}
