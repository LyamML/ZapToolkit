import { useEffect, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { TextStatsWorkerClient } from '../../workers/TextStatsWorkerClient';
import { focusOf } from './aliases';
import { remoteOf } from './remote';
import { TextAnalysis } from './TextAnalysis';
import { TextAnalysisSession } from './TextAnalysisSession';

/** Wires the text analysis tool to its Web Worker and the clipboard. */
export default function TextAnalysisPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  // Nothing starts here: React may call this twice and keep one (StrictMode). The worker
  // starts with the first request of a long text.
  const [wiring] = useState(() => {
    const worker = typeof Worker === 'function' ? TextStatsWorkerClient.forBrowser() : undefined;
    return {
      worker,
      session: new TextAnalysisSession(
        worker === undefined ? undefined : remoteOf(worker),
        focusOf(alias.preset),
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
    wiring.session.setLanguage(locale);
  }, [wiring, locale]);

  return <TextAnalysis session={wiring.session} clipboard={navigator.clipboard} />;
}
