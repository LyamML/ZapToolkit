import { useEffect, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { TemporalProvider } from '../../engines/dates/TemporalProvider';
import { ToolBand } from '../../ui/ToolBand';
import { modeOf } from './aliases';
import { CronHelper } from './CronHelper';
import { CronHelperSession } from './CronHelperSession';
import { CRON_HELPER_ID } from './definition';
import { texts } from './texts';

const provider = TemporalProvider.forBrowser();

/** Wires the cron tool to Temporal (the browser's, or the polyfill) and the clipboard. */
export default function CronHelperPage({ alias }: ToolPageProps): React.JSX.Element {
  return <CronHelperLoader alias={alias} provider={provider} />;
}

/** The page with its source of Temporal given: tests take the polyfill path or its failure. */
export function CronHelperLoader({
  alias,
  provider,
}: ToolPageProps & { readonly provider: TemporalProvider }): React.JSX.Element {
  const locale = useLocale();
  const mode = modeOf(alias.preset);
  const [session, setSession] = useState<CronHelperSession | 'failed' | undefined>(() => {
    const native = provider.peek();
    return native === undefined ? undefined : new CronHelperSession(native, mode);
  });

  useEffect(() => {
    if (session !== undefined) return;
    let live = true;
    provider.load().then(
      (loaded) => {
        if (live) setSession(new CronHelperSession(loaded, mode));
      },
      () => {
        if (live) setSession('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [session, provider, mode]);

  if (session !== undefined && session !== 'failed') {
    return <CronHelper session={session} clipboard={navigator.clipboard} />;
  }
  const t = texts[locale];
  return (
    <div className="cron">
      <ToolBand
        toolId={CRON_HELPER_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="calendar"
        tint="violet"
      />
      {session === 'failed' ? (
        <div className="cron-work">
          <p className="cron-error" role="alert">
            {t.noTemporal}
          </p>
        </div>
      ) : null}
    </div>
  );
}
