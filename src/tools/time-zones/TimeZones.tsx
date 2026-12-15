import { useEffect, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { ChangesCard } from './ChangesCard';
import { TIME_ZONES_ID } from './definition';
import { EntryCard } from './EntryCard';
import { Planner } from './Planner';
import { texts } from './texts';
import type { TimeZonesSession } from './TimeZonesSession';
import { ZoneList } from './ZoneList';

/** The clock of « Maintenant » moves every second. */
const TICK_MS = 1000;

export interface TimeZonesProps {
  readonly session: TimeZonesSession;
}

/**
 * The time zones tool: a date and time (or now) written in each zone of a list, a planner
 * that lays the 24 hours of the day side by side, and the clock changes of the zone.
 */
export function TimeZones({ session }: TimeZonesProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  // What the last action did, said once to screen readers: a zone added, removed, moved.
  const [status, setStatus] = useState('');

  useEffect(() => {
    session.setLocale(locale);
  }, [session, locale]);

  const following = state.mode === 'now';
  useEffect(() => {
    if (!following) return undefined;
    const timer = setInterval(() => {
      session.tick();
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [following, session]);

  return (
    <div className="tz">
      <ToolBand
        toolId={TIME_ZONES_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="globe"
        tint="violet"
      />
      <div className="tz-col">
        <EntryCard session={session} state={state} t={t} />
        <ZoneList session={session} state={state} t={t} onStatus={setStatus} />
        {state.plan === undefined ? null : (
          <Planner
            session={session}
            plan={state.plan}
            reference={state.reference}
            date={state.date}
            t={t}
            locale={locale}
          />
        )}
        {state.changes === undefined ? null : (
          <ChangesCard changes={state.changes} t={t} locale={locale} />
        )}
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="tz-help">
          <ToolHelp steps={t.help.steps} tips={t.help.tips} />
        </div>
      </div>
    </div>
  );
}
