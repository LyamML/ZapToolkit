import { useEffect, useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { CharactersWorkerClient } from '../../workers/CharactersWorkerClient';
import { modeOf } from './aliases';
import { Characters } from './Characters';
import { CharactersSession } from './CharactersSession';
import { remoteOf } from './remote';

/** Wires the character inspector to its Web Worker and the clipboard. */
export default function CharactersPage({ alias }: ToolPageProps): React.JSX.Element {
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first request of a big text.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? CharactersWorkerClient.forBrowser() : undefined;
    return {
      worker,
      session: new CharactersSession(
        worker === undefined ? undefined : remoteOf(worker),
        modeOf(alias.preset),
      ),
      closing: undefined as ReturnType<typeof setTimeout> | undefined,
    };
  });

  // Closed a moment later: React's development check mounts the page twice in a row.
  useEffect(() => {
    clearTimeout(wiring.closing);
    return () => {
      wiring.closing = setTimeout(() => {
        wiring.session.dispose();
        wiring.worker?.dispose();
      }, 0);
    };
  }, [wiring]);

  return <Characters session={wiring.session} clipboard={navigator.clipboard} />;
}
