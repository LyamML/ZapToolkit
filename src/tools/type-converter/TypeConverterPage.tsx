import { useEffect, useState } from 'react';

import { converterHandoff } from '../../app/handoff/TextHandoff';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { CodegenWorkerClient, CodegenWorkerError } from '../../workers/CodegenWorkerClient';
import { presetOf } from './aliases';
import { exampleOf } from './example';
import { TypeConverter } from './TypeConverter';
import { TypeConverterSession, type CodegenRequester } from './TypeConverterSession';

/** Without Web Workers nothing is converted: every request says so (E10). */
const NO_WORKER: CodegenRequester & { dispose(): void } = {
  request: () => Promise.reject(new CodegenWorkerError({ code: 'no-worker' })),
  dispose: () => undefined,
};

/**
 * Wires the converter to its worker. The page opens on the JSON handed over by the JSON
 * workshop ("Other languages"), or on the example of the address; when it closes, the worker ends.
 */
export default function TypeConverterPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first request, made by the effect below.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? CodegenWorkerClient.forBrowser() : NO_WORKER;
    const preset = presetOf(alias.preset);
    const handed = converterHandoff.take();
    // A JSON handed over is converted as it is; an address from code opens its example.
    const text =
      preset?.source === undefined
        ? (handed ?? exampleOf('json', locale))
        : exampleOf(preset.source, locale);
    const session = new TypeConverterSession(worker, {
      text,
      target: preset?.target ?? 'java',
    });
    return { worker, session, closing: undefined as ReturnType<typeof setTimeout> | undefined };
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

  return <TypeConverter alias={alias} session={wiring.session} />;
}
