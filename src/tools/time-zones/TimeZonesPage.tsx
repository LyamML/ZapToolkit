import { useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { TemporalProvider } from '../../engines/dates/TemporalProvider';
import { ToolBand } from '../../ui/ToolBand';
import { useTemporal } from '../../ui/useTemporal';
import { presetOf } from './aliases';
import { TIME_ZONES_ID } from './definition';
import { texts } from './texts';
import { TimeZones } from './TimeZones';
import { TimeZonesSession } from './TimeZonesSession';
import { memoryZoneStore, zoneStore, type ZoneListStore } from './zoneStore';

const provider = TemporalProvider.forBrowser();

function storeOfBrowser(): ZoneListStore {
  try {
    return zoneStore(window.localStorage);
  } catch {
    // Storage blocked: the list lasts for the visit.
    return memoryZoneStore();
  }
}

/** Wires the tool to Temporal (the browser's, or the polyfill) and to this browser's storage. */
export default function TimeZonesPage({ alias }: ToolPageProps): React.JSX.Element {
  return <TimeZonesLoader alias={alias} provider={provider} />;
}

/** The page with its source of Temporal given: tests take the polyfill path or its failure. */
export function TimeZonesLoader({
  alias,
  provider,
}: ToolPageProps & { readonly provider: TemporalProvider }): React.JSX.Element {
  const locale = useLocale();
  const temporal = useTemporal(provider);
  const [session, setSession] = useState<TimeZonesSession>();
  if (temporal !== undefined && temporal !== 'failed' && session === undefined) {
    setSession(
      new TimeZonesSession(temporal, storeOfBrowser(), {
        locale,
        mode: presetOf(alias.preset) === 'picked' ? 'picked' : 'now',
      }),
    );
  }
  if (session !== undefined) return <TimeZones session={session} />;
  const t = texts[locale];
  return (
    <div className="tz">
      <ToolBand
        toolId={TIME_ZONES_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="globe"
        tint="violet"
      />
      {temporal === 'failed' ? (
        <div className="tz-col">
          <p className="tz-note is-error" role="alert">
            {t.errors.noTemporal}
          </p>
        </div>
      ) : null}
    </div>
  );
}
