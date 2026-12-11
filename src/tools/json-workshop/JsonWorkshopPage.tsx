import { useEffect, useState } from 'react';

import { fileHandoff } from '../../app/handoff/FileHandoff';
import { workshopHandoff } from '../../app/handoff/TextHandoff';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { JsonWorkerClient, JsonWorkerError } from '../../workers/JsonWorkerClient';
import { EXAMPLE_SCHEMA, exampleText } from './examples';
import { JsonWorkshop } from './JsonWorkshop';
import { JsonWorkshopSession, type JsonRequester } from './JsonWorkshopSession';
import { presetFor } from './presets';
import { openJsonFiles } from './readJsonFile';
import { texts } from './texts';

/** Without Web Workers nothing is computed: every request says so (spec E9). */
const NO_WORKER: JsonRequester & { dispose(): void } = {
  request: () => Promise.reject(new JsonWorkerError({ code: 'no-worker' })),
  dispose: () => undefined,
};

/**
 * Wires the workshop to its worker. The page opens on the example of its address, or on
 * the JSON dropped on the home page; when it closes, the worker ends.
 */
export default function JsonWorkshopPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  const [wiring] = useState(() => {
    const preset = presetFor(alias.preset);
    const worker = typeof Worker === 'function' ? JsonWorkerClient.forBrowser() : NO_WORKER;
    // A JSON handed over by the data formats tool ("Open in the JSON workshop") comes first.
    const handed = workshopHandoff.peek();
    const session = new JsonWorkshopSession(worker, {
      text: handed ?? exampleText(preset.example, locale),
      tab: preset.tab,
      schemaText: EXAMPLE_SCHEMA,
      words: texts[locale].sampleWords,
      settings: { schemaMode: preset.schemaMode, sortKeys: preset.sortKeys },
    });
    return {
      worker,
      session,
      dropped: fileHandoff.take(),
      closing: undefined as ReturnType<typeof setTimeout> | undefined,
    };
  });

  useEffect(() => {
    workshopHandoff.take();
    void openJsonFiles(wiring.dropped, wiring.session);
  }, [wiring]);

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

  return <JsonWorkshop alias={alias} session={wiring.session} />;
}
