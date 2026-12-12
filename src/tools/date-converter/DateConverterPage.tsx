import { useEffect, useState } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { TemporalProvider, type TemporalApi } from '../../engines/dates/TemporalProvider';
import { ToolBand } from '../../ui/ToolBand';
import { DateConverter } from './DateConverter';
import { DateConverterSession } from './DateConverterSession';
import { DATE_CONVERTER_ID } from './definition';
import { isUsRegion } from './locale';
import { texts } from './texts';
import { memoryZoneStore, zoneStore } from './zoneStore';

const provider = TemporalProvider.forBrowser();

function storeOfBrowser(): ReturnType<typeof zoneStore> {
  try {
    return zoneStore(window.localStorage);
  } catch {
    return memoryZoneStore();
  }
}

/**
 * Wires the converter to Temporal: the browser's at once, or the polyfill loaded first
 * (Safari); if it cannot load (offline before the first visit), the page says so (E8).
 */
export default function DateConverterPage({ alias }: ToolPageProps): React.JSX.Element {
  return <DateConverterLoader alias={alias} provider={provider} />;
}

/** The page with its source of Temporal given: tests take the polyfill path or its failure. */
export function DateConverterLoader({
  alias,
  provider,
}: ToolPageProps & { readonly provider: TemporalProvider }): React.JSX.Element {
  const locale = useLocale();
  const [settings] = useState(() => ({ locale, usRegion: isUsRegion(navigator.language) }));
  // Native Temporal: the session exists from the first render, nothing flashes.
  const [session, setSession] = useState<DateConverterSession | 'failed' | undefined>(() => {
    const native = provider.peek();
    return native === undefined ? undefined : sessionOf(native, settings);
  });

  useEffect(() => {
    if (session !== undefined) return;
    let live = true;
    provider.load().then(
      (loaded) => {
        if (live) setSession(sessionOf(loaded, settings));
      },
      () => {
        if (live) setSession('failed');
      },
    );
    return () => {
      live = false;
    };
  }, [session, settings, provider]);

  if (session !== undefined && session !== 'failed') {
    return <DateConverter alias={alias} session={session} />;
  }
  const t = texts[locale];
  return (
    <div className="dates">
      <ToolBand
        toolId={DATE_CONVERTER_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="clock"
        tint="violet"
      />
      {session === 'failed' ? (
        <div className="dates-col">
          <p className="dates-note is-error" role="alert">
            {t.errors.noTemporal}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function sessionOf(
  temporal: TemporalApi,
  settings: { readonly locale: Locale; readonly usRegion: boolean },
): DateConverterSession {
  return new DateConverterSession(temporal, storeOfBrowser(), settings);
}
