import { useEffect, useState } from 'react';

import { converterHandoff } from '../../app/handoff/TextHandoff';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { TARGET_LANGUAGES } from '../../engines/codegen/TypeConverter';
import { CodegenWorkerClient, CodegenWorkerError } from '../../workers/CodegenWorkerClient';
import { exampleJson } from './example';
import { TypeConverter } from './TypeConverter';
import { TypeConverterSession, type CodegenRequester } from './TypeConverterSession';

/** Without Web Workers nothing is converted: every request says so (E10). */
const NO_WORKER: CodegenRequester & { dispose(): void } = {
  request: () => Promise.reject(new CodegenWorkerError({ code: 'no-worker' })),
  dispose: () => undefined,
};

/**
 * Wires the converter to its worker. The page opens on the JSON handed over by the JSON
 * workshop ("Other languages"), or on the example; when it closes, the worker ends.
 */
export default function TypeConverterPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first request, made by the effect below.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? CodegenWorkerClient.forBrowser() : NO_WORKER;
    const target = TARGET_LANGUAGES.find((name) => name === alias.preset) ?? 'java';
    const session = new TypeConverterSession(worker, {
      text: converterHandoff.take() ?? exampleJson(locale),
      target,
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
