import { useEffect, useRef, useState } from 'react';

import { fileHandoff } from '../../app/handoff/FileHandoff';
import { csvWorkshopHandoff } from '../../app/handoff/TextHandoff';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { CsvWorkerError, CsvWorkshopWorkerClient } from '../../workers/CsvWorkshopWorkerClient';
import { CsvWorkshop } from './CsvWorkshop';
import { CsvWorkshopSession, type CsvRequester } from './CsvWorkshopSession';
import { texts } from './texts';

/** Without Web Workers nothing opens: every request says so (E11). */
const NO_WORKER: CsvRequester = {
  request: () => Promise.reject(new CsvWorkerError({ code: 'no-worker' })),
  dispose: () => undefined,
  onProgress: () => undefined,
};

/**
 * Wires the workshop to its worker. The page opens on the file dropped on the home page, or
 * on the CSV handed over by Data formats; when it closes, the worker ends and the table with it.
 */
export default function CsvWorkshopPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  // Nothing starts here: React may call this twice and keep one (StrictMode).
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? CsvWorkshopWorkerClient.forBrowser() : NO_WORKER;
    return {
      worker,
      session: new CsvWorkshopSession(worker),
      dropped: fileHandoff.take(),
      // Read, not erased: React may render this twice; the effect below erases it.
      handed: csvWorkshopHandoff.peek(),
      closing: undefined as ReturnType<typeof setTimeout> | undefined,
    };
  });

  const started = useRef(false);

  // Closed a moment later: React's development check mounts the page twice in a row.
  useEffect(() => {
    clearTimeout(wiring.closing);
    csvWorkshopHandoff.take();
    if (!started.current) {
      started.current = true;
      if (wiring.dropped.length > 0) void wiring.session.openFiles(wiring.dropped);
      else if (wiring.handed !== undefined) {
        void wiring.session.openText(wiring.handed, `${texts[locale].pastedName}.csv`);
      }
    }
    return () => {
      wiring.closing = setTimeout(() => {
        wiring.session.dispose();
        wiring.worker.dispose();
      }, 0);
    };
    // The language only names a handed text: a change of language opens nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wiring]);

  return <CsvWorkshop alias={alias} session={wiring.session} />;
}
