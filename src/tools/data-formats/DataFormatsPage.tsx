import { useEffect, useState } from 'react';

import { fileHandoff } from '../../app/handoff/FileHandoff';
import { csvToDataHandoff, dataHandoff } from '../../app/handoff/TextHandoff';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { DataExamples } from '../../engines/data/DataExamples';
import { DataWorkerClient, DataWorkerError } from '../../workers/DataWorkerClient';
import { presetOf, presetWrite } from './aliases';
import { DataFormats } from './DataFormats';
import { DataFormatsSession, type DataRequester } from './DataFormatsSession';
import { openDataFiles } from './openFiles';

/** Without Web Workers nothing is converted: every request says so (E11). */
const NO_WORKER: DataRequester & { dispose(): void } = {
  request: () => Promise.reject(new DataWorkerError({ code: 'no-worker' })),
  dispose: () => undefined,
};

/**
 * Wires the tool to its worker. The page opens on the JSON handed over by the JSON workshop
 * ("Other formats"), on the file dropped on the home page, or on the example of its address;
 * when it closes, the worker ends.
 */
export default function DataFormatsPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first request, made by the effect below.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? DataWorkerClient.forBrowser() : NO_WORKER;
    const preset = presetOf(alias.preset) ?? { from: 'csv' as const, to: 'json' as const };
    // Read, not erased: React may render this twice; the effect below erases it.
    const handed = dataHandoff.peek();
    const handedCsv = csvToDataHandoff.peek();
    const dropped = fileHandoff.take();
    const session = new DataFormatsSession(
      worker,
      handed !== undefined
        ? { text: handed, from: 'json', to: 'yaml' }
        : handedCsv !== undefined
          ? { text: handedCsv, from: 'csv', to: 'json' }
          : {
              text: DataExamples.for(preset.from, locale),
              to: preset.to,
              write: presetWrite(alias.preset),
            },
    );
    return {
      worker,
      session,
      dropped,
      closing: undefined as ReturnType<typeof setTimeout> | undefined,
    };
  });

  // Closed a moment later: React's development check mounts the page twice in a row.
  useEffect(() => {
    clearTimeout(wiring.closing);
    dataHandoff.take();
    csvToDataHandoff.take();
    wiring.session.start();
    void openDataFiles(wiring.dropped, wiring.session);
    return () => {
      wiring.closing = setTimeout(() => {
        wiring.session.dispose();
        wiring.worker.dispose();
      }, 0);
    };
  }, [wiring]);

  return <DataFormats alias={alias} session={wiring.session} />;
}
