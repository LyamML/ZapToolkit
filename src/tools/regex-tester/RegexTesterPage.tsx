import { useEffect, useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { RegexWorkerClient } from '../../workers/RegexWorkerClient';
import { startOf } from './aliases';
import { RegexSession } from './RegexSession';
import { RegexTester } from './RegexTester';

/**
 * Wires the regex tester to its Web Worker and the clipboard. When the page closes, the
 * worker ends, and the text with it.
 */
export default function RegexTesterPage({ alias }: ToolPageProps): React.JSX.Element {
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first run, asked by the effect below.
  const [wiring] = useState(() => {
    const worker = RegexWorkerClient.forBrowser();
    return {
      worker,
      session: new RegexSession(worker, startOf(alias.preset)),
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

  return <RegexTester session={wiring.session} clipboard={navigator.clipboard} />;
}
