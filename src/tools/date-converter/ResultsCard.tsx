import { useId } from 'react';

import {
  DISCORD_STYLES,
  isDiscordStyle,
  type DateLocale,
  type Reading,
} from '../../engines/dates/Reading';
import { Icon } from '../../ui/icons';
import type { DatePreset } from './aliases';
import type { DateConverterSession, DateState } from './DateConverterSession';
import { discordRow, resultRows } from './rows';
import type { DateTexts } from './texts';

interface ResultsCardProps {
  readonly reading: Reading;
  readonly session: DateConverterSession;
  readonly state: DateState;
  readonly preset: DatePreset;
  readonly t: DateTexts;
  readonly locale: DateLocale;
  readonly copied: string | undefined;
  readonly onCopy: (key: string, text: string) => void;
  /** The last results, kept greyed while an error waits to be shown (11). */
  readonly stale: boolean;
}

function CopyButton({
  label,
  done,
  onClick,
}: {
  readonly label: string;
  readonly done: boolean;
  readonly onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="icon-button dates-copy"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon name={done ? 'check' : 'copy'} size={18} />
    </button>
  );
}

/** The result lines (spec 2.4), then the Discord line (D-069 § 2). */
export function ResultsCard({
  reading,
  session,
  state,
  preset,
  t,
  locale,
  copied,
  onCopy,
  stale,
}: ResultsCardProps): React.JSX.Element {
  const styleId = useId();
  const context = { zone: state.zone, locale, now: state.tick };
  const rows = resultRows(reading, preset, { ...context, t });
  const style = session.discordStyle();
  const discord = discordRow(reading, style, context);
  return (
    <section
      className={stale ? 'dates-card is-stale' : 'dates-card'}
      aria-labelledby={`${styleId}-title`}
    >
      <h2 className="dates-head" id={`${styleId}-title`}>
        {t.results}
      </h2>
      <dl className="dates-list">
        {rows.map((row, index) => (
          <div
            key={row.id}
            className={`dates-item${index === 0 ? ' is-lead' : ''}${row.words ? ' is-text' : ''}`}
          >
            <dt>{row.label}</dt>
            <dd>
              {row.value}
              {row.sub === undefined ? null : <span className="dates-sub">{row.sub}</span>}
            </dd>
            <CopyButton
              label={t.copy(row.label)}
              done={copied === row.id}
              onClick={() => {
                onCopy(row.id, row.copy);
              }}
            />
          </div>
        ))}
        <div className="dates-item dates-discord">
          <dt>{t.rows.discord}</dt>
          <dd>
            <code>{discord.tag}</code>
            <span className="dates-style">
              <label htmlFor={styleId} className="visually-hidden">
                {t.discordStyleLabel}
              </label>
              <select
                id={styleId}
                value={style}
                onChange={(event) => {
                  if (isDiscordStyle(event.target.value))
                    session.setDiscordStyle(event.target.value);
                }}
              >
                {DISCORD_STYLES.map((option) => (
                  <option key={option} value={option}>
                    {`${option} · ${t.discordStyles[option]}${option === 'f' ? ` ${t.discordDefault}` : ''}`}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={16} />
            </span>
            <span className="dates-preview">
              {t.discordPreview} <b>{discord.preview}</b>
            </span>
          </dd>
          <CopyButton
            label={t.copy(t.rows.discord)}
            done={copied === 'discord'}
            onClick={() => {
              onCopy('discord', discord.tag);
            }}
          />
        </div>
      </dl>
    </section>
  );
}
