import { memo } from 'react';

import type { CronExpression } from '../../engines/cron/CronExpression';
import type { CronRun } from '../../engines/cron/CronSchedule';
import { Icon } from '../../ui/icons';
import type { CopyButton, Texts } from './CronHelper';
import { RUN_COUNTS, type CronHelperSession, type CronHelperState } from './CronHelperSession';

interface RunsCardProps {
  readonly session: CronHelperSession;
  readonly state: CronHelperState;
  readonly cron: CronExpression;
  readonly t: Texts;
  readonly id: string;
  readonly locale: 'en' | 'fr';
  readonly copyButton: CopyButton;
}

function formatterOf(locale: 'en' | 'fr', zone: string, seconds: boolean): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
    hourCycle: 'h23',
    timeZoneName: 'shortOffset',
    timeZone: zone,
  });
}

function wallTime(run: CronRun, seconds: boolean): string {
  const { hour, minute, second } = run.wall;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(hour)}:${pad(minute)}${seconds ? `:${pad(second)}` : ''}`;
}

/** The next runs of the line, in a time zone, with the changes of time they meet. */
export function RunsCard({
  session,
  state,
  cron,
  t,
  id,
  locale,
  copyButton,
}: RunsCardProps): React.JSX.Element {
  const r = t.runs;
  const runs = state.runs?.runs ?? [];
  const format = formatterOf(locale, state.zone, cron.hasSeconds);
  const iso = runs.map((run) => run.zoned.toString({ timeZoneName: 'never' })).join('\n');
  return (
    <section className="cron-card" aria-labelledby={`${id}-runs`}>
      <div className="cron-card-head">
        <h2 id={`${id}-runs`}>{r.title}</h2>
        {runs.length > 0 && copyButton(iso, 'runs', r.runsCopied, r.copyRuns)}
      </div>
      {!cron.isReboot && (
        <div className="cron-settings">
          <div className="cron-select">
            <label htmlFor={`${id}-zone`}>{r.zone}</label>
            <span className="cron-select-box">
              <select
                id={`${id}-zone`}
                value={state.zone}
                onChange={(event) => {
                  session.setZone(event.target.value);
                }}
              >
                <ZoneOptions
                  zones={session.zones()}
                  deviceZone={state.deviceZone}
                  device={r.device(state.deviceZone)}
                />
              </select>
              <Icon name="chevron-down" size={16} />
            </span>
          </div>
          <div className="cron-select">
            <label htmlFor={`${id}-count`}>{r.count}</label>
            <span className="cron-select-box">
              <select
                id={`${id}-count`}
                value={state.count}
                onChange={(event) => {
                  const count = RUN_COUNTS.find((option) => String(option) === event.target.value);
                  if (count !== undefined) session.setCount(count);
                }}
              >
                {RUN_COUNTS.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={16} />
            </span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              session.refresh();
            }}
          >
            <Icon name="refresh" size={16} />
            {r.refresh}
          </button>
        </div>
      )}
      {cron.isReboot ? (
        <p className="cron-hint">{r.reboot}</p>
      ) : runs.length === 0 ? (
        <p className="cron-hint">{r.none}</p>
      ) : (
        <>
          <ol className="cron-runs" aria-labelledby={`${id}-runs`}>
            {runs.map((run) => (
              <li
                key={run.zoned.epochMilliseconds}
                className={run.shift === 'none' ? undefined : 'is-shifted'}
              >
                <time dateTime={run.zoned.toString({ timeZoneName: 'never' })}>
                  {format.format(run.zoned.epochMilliseconds)}
                </time>
                {run.shift !== 'none' && (
                  <span className="cron-shift">
                    <span className="cron-tag">{r.shiftTags[run.shift]}</span>
                    {run.shift === 'gap' && (
                      <small>{r.asked(wallTime(run, cron.hasSeconds))}</small>
                    )}
                    <small>{r.shifts[run.shift]}</small>
                  </span>
                )}
              </li>
            ))}
          </ol>
          {state.runs?.complete === false && <p className="cron-hint">{r.fewer(runs.length)}</p>}
        </>
      )}
    </section>
  );
}

/** The ~400 zones, drawn again only when the language changes. */
const ZoneOptions = memo(function ZoneOptions({
  zones,
  deviceZone,
  device,
}: {
  readonly zones: readonly string[];
  readonly deviceZone: string;
  readonly device: string;
}): React.JSX.Element {
  return (
    <>
      {zones.map((zone) => (
        <option key={zone} value={zone}>
          {zone === deviceZone ? device : zone}
        </option>
      ))}
    </>
  );
});
