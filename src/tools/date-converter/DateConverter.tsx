import { useEffect, useRef } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useNarrow } from '../../ui/useNarrow';
import { presetOf } from './aliases';
import type { DateConverterSession } from './DateConverterSession';
import { DATE_CONVERTER_ID } from './definition';
import { EntryCard } from './EntryCard';
import { shownReading } from './shownReading';
import { EXAMPLES, isUsRegion } from './locale';
import { ResultsCard } from './ResultsCard';
import { texts } from './texts';
import { useCopy } from './useCopy';
import { ZonesCard } from './ZonesCard';

/** The relative line counts again every 30 seconds, without being announced (spec 2.4). */
const REFRESH_MS = 30_000;

export interface DateConverterProps {
  readonly alias: ToolAlias;
  readonly session: DateConverterSession;
}

/**
 * The date converter (D-069): one field that reads everything, « Lu comme », the result
 * lines and the other time zones, in one column (mock-up `date-converter.html`).
 */
export function DateConverter({ alias, session }: DateConverterProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const narrow = useNarrow();
  const { copied, notice, copy } = useCopy();
  const fieldRef = useRef<HTMLInputElement>(null);
  const entryRef = useRef<HTMLDivElement>(null);
  const preset = presetOf(alias.preset);

  useEffect(() => {
    session.setLocale(locale, isUsRegion(navigator.language));
  }, [session, locale]);

  useEffect(() => {
    const timer = setInterval(() => {
      session.refresh();
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [session]);

  const reading = shownReading(state);
  const stale = state.outcome.status !== 'ok';

  /** An example of the help: written in the field, then the field and its results in view. */
  function tryExample(example: string): void {
    session.setText(example);
    fieldRef.current?.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      entryRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  return (
    <div className="dates">
      <ToolBand
        toolId={DATE_CONVERTER_ID}
        toolName={t.toolName}
        description={t.subtitle}
        icon="clock"
        tint="violet"
      />
      <div className="dates-col">
        <div ref={entryRef} className="dates-entry-wrap">
          <EntryCard session={session} state={state} t={t} narrow={narrow} fieldRef={fieldRef} />
        </div>
        {reading !== undefined ? (
          <ResultsCard
            reading={reading}
            stale={stale}
            session={session}
            state={state}
            preset={preset}
            t={t}
            locale={locale}
            copied={copied}
            onCopy={copy}
          />
        ) : null}
        <ZonesCard
          session={session}
          state={state}
          t={t}
          locale={locale}
          copied={copied}
          onCopy={copy}
        />
        <p className="visually-hidden" role="status">
          {notice === 'copied' ? t.copied : notice === 'failed' ? t.copyFailed : ''}
        </p>
        <div className="dates-help">
          <ToolHelp
            steps={t.help.steps}
            tips={t.help.tips}
            action={
              <p className="dates-help-try">
                {t.help.try}{' '}
                {EXAMPLES[locale].map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="dates-ex"
                    onClick={() => {
                      tryExample(example);
                    }}
                  >
                    {example}
                  </button>
                ))}
              </p>
            }
          />
        </div>
      </div>
    </div>
  );
}
