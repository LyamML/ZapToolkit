import { useEffect, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { saveFile } from '../../ui/saveFile';
import { TextCleanWorkerClient } from '../../workers/TextCleanWorkerClient';
import { presetOf } from './aliases';
import { Cleaner } from './Cleaner';
import { CleanerSession } from './CleanerSession';
import { remoteOf } from './remote';

function save(text: string, name: string): void {
  saveFile(new TextEncoder().encode(text), name, 'text/plain;charset=utf-8');
}

/** Wires the text cleaner to its Web Worker, the clipboard and the download. */
export default function CleanerPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first request of a long text.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? TextCleanWorkerClient.forBrowser() : undefined;
    return {
      worker,
      session: new CleanerSession(
        worker === undefined ? undefined : remoteOf(worker),
        presetOf(alias.preset),
        locale,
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

  useEffect(() => {
    wiring.session.setLocale(locale);
  }, [wiring, locale]);

  return <Cleaner session={wiring.session} clipboard={navigator.clipboard} onSave={save} />;
}
