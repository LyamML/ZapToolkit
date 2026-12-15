import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import { describeCron } from '../../engines/cron/CronDescription';
import type { CronExpression } from '../../engines/cron/CronExpression';
import type { FieldName } from '../../engines/cron/CronField';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { problemText } from './problemText';
import { BuilderCard } from './BuilderCard';
import {
  CRON_MODES,
  PRESETS,
  type CronHelperSession,
  type CronHelperState,
  type CronMode,
} from './CronHelperSession';
import { CRON_HELPER_ID } from './definition';
import { RunsCard } from './RunsCard';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface CronHelperProps {
  readonly session: CronHelperSession;
  readonly clipboard: ClipboardAccess | undefined;
}

export type Texts = (typeof texts)['en'];

/** Copies a text, with what it is called; `which` names the button that shows "Copied". */
export type CopyButton = (
  text: string,
  which: string,
  what: string,
  label: string,
) => React.JSX.Element;

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/** The cron tool: read a line in plain words, list its next runs, or build one. Nothing leaves the page. */
export function CronHelper({ session, clipboard }: CronHelperProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { mode, parsed } = state;
  const cron = parsed?.ok === true ? parsed.value : undefined;

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function changeMode(next: CronMode): void {
    session.setMode(next);
    // The address names the mode, never the line.
    replacePath(pathOf(next));
  }

  function copy(text: string, which: string, what: string): void {
    if (clipboard === undefined) return;
    clipboard.writeText(text).then(
      () => {
        setCopied(which);
        setStatus((previous) => nextStatus(previous, t.copiedStatus(what)));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(null);
        }, COPIED_MS);
      },
      () => undefined,
    );
  }

  const copyButton: CopyButton = (text, which, what, label) => (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      aria-label={`${copied === which ? t.copied : label} · ${what}`}
      onClick={() => {
        copy(text, which, what);
      }}
    >
      <Icon name={copied === which ? 'check' : 'copy'} size={16} />
      {copied === which ? t.copied : label}
    </button>
  );

  const canClear = mode === 'read' ? state.line !== '' : state.line !== '* * * * *';

  return (
    <>
      <div className="cron">
        <ToolBand
          toolId={CRON_HELPER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="calendar"
          tint="violet"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="cron-work">
          <div className="cron-col">
            <div className="cron-bar">
              <fieldset className="cron-modes">
                <legend className="visually-hidden">{t.modes.legend}</legend>
                {CRON_MODES.map((option) => (
                  <label key={option}>
                    <input
                      type="radio"
                      name={`${id}-mode`}
                      value={option}
                      checked={mode === option}
                      onChange={() => {
                        changeMode(option);
                      }}
                    />
                    {t.modes[option]}
                  </label>
                ))}
              </fieldset>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                disabled={!canClear}
                onClick={() => {
                  session.clear();
                  if (mode === 'read') document.getElementById(`${id}-line`)?.focus();
                }}
              >
                <Icon name="eraser" size={16} />
                {t.clear}
              </button>
            </div>

            {mode === 'read' ? (
              <LineCard session={session} state={state} t={t} id={id} />
            ) : (
              <>
                <BuilderCard session={session} state={state} t={t} id={id} />
                <section className="cron-card cron-built" aria-labelledby={`${id}-built`}>
                  <div className="cron-card-head">
                    <h2 id={`${id}-built`}>{t.line.built}</h2>
                    {copyButton(state.line, 'line', t.line.lineCopied, t.line.copyLine)}
                  </div>
                  <code className="cron-built-line" aria-labelledby={`${id}-built`}>
                    {state.line}
                  </code>
                </section>
              </>
            )}

            {cron !== undefined && (
              <MeaningCard cron={cron} t={t} id={id} locale={locale} copyButton={copyButton} />
            )}
            {cron !== undefined && state.runs !== undefined && (
              <RunsCard
                session={session}
                state={state}
                cron={cron}
                t={t}
                id={id}
                locale={locale}
                copyButton={copyButton}
              />
            )}
          </div>
        </div>
      </div>
      <div className="cron-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

interface CardProps {
  readonly session: CronHelperSession;
  readonly state: CronHelperState;
  readonly t: Texts;
  readonly id: string;
}

function LineCard({ session, state, t, id }: CardProps): React.JSX.Element {
  const { parsed } = state;
  const problem = parsed?.ok === false ? parsed.problem : undefined;
  const cron = parsed?.ok === true ? parsed.value : undefined;
  const written = cron?.fieldTexts ?? [];
  const names: readonly FieldName[] = cron?.hasSeconds === true ? ['second', ...BUILT] : BUILT;
  return (
    <section className="cron-card cron-input" aria-label={t.line.label}>
      <h2>
        <label htmlFor={`${id}-line`}>{t.line.label}</label>
      </h2>
      <input
        id={`${id}-line`}
        className="cron-field"
        type="text"
        value={state.line}
        placeholder={t.line.placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        aria-invalid={problem !== undefined}
        aria-describedby={`${id}-line-hint`}
        onChange={(event) => {
          session.setLine(event.target.value);
        }}
      />
      <div id={`${id}-line-hint`}>
        {problem === undefined ? (
          <p className="cron-hint">{t.line.hint}</p>
        ) : (
          <p className="cron-error" role="alert">
            <Icon name="alert" size={18} />
            <span>{problemText(problem, t)}</span>
          </p>
        )}
      </div>
      {cron !== undefined && written.length > 0 && (
        <ol className="cron-strip" aria-label={t.line.fields}>
          {written.map((text, index) => {
            const name = names[index] ?? 'minute';
            return (
              <li key={index}>
                <code>{text}</code>
                <small>{t.fieldTitles[name]}</small>
              </li>
            );
          })}
        </ol>
      )}
      {cron?.command !== undefined && (
        <p className="cron-hint">
          {t.line.command} <code>{cron.command}</code>
        </p>
      )}
      <div className="cron-presets">
        <h3 id={`${id}-presets`}>{t.line.presets}</h3>
        <ul aria-labelledby={`${id}-presets`}>
          {PRESETS.map((preset) => (
            <li key={preset}>
              <button
                type="button"
                className="cron-preset"
                aria-pressed={state.line.trim() === preset}
                onClick={() => {
                  session.setLine(preset);
                }}
              >
                <code>{preset}</code>
                <span>{t.presets[preset]}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const BUILT = ['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek'] as const;

function MeaningCard({
  cron,
  t,
  id,
  locale,
  copyButton,
}: {
  readonly cron: CronExpression;
  readonly t: Texts;
  readonly id: string;
  readonly locale: 'en' | 'fr';
  readonly copyButton: CopyButton;
}): React.JSX.Element {
  const description = describeCron(cron, locale);
  const m = t.meaning;
  const notes: string[] = [];
  if (cron.isReboot) notes.push(m.reboot);
  else if (cron.macro !== undefined) notes.push(m.macro(cron.macro, cron.fieldTexts.join(' ')));
  if (cron.hasSeconds) notes.push(m.seconds);
  const quartz = cron.fieldTexts.some((text) => /[LW#?]/i.test(text.replace(/[A-Z]{3}/gi, '')));
  if (quartz) notes.push(m.quartz);
  if (cron.dayRule === 'or') notes.push(m.orRule);
  if (cron.dayRule === 'and') notes.push(m.andRule);
  return (
    <section className="cron-card" aria-labelledby={`${id}-meaning`}>
      <div className="cron-card-head">
        <h2 id={`${id}-meaning`}>{m.title}</h2>
        {copyButton(description.sentence, 'sentence', m.sentenceCopied, m.copySentence)}
      </div>
      <p className="cron-sentence">{description.sentence}</p>
      {description.fields.length > 0 && (
        <table className="cron-table">
          <thead>
            <tr>
              <th scope="col" className="visually-hidden">
                {m.field}
              </th>
              <th scope="col">{m.written}</th>
              <th scope="col">{m.means}</th>
            </tr>
          </thead>
          <tbody>
            {description.fields.map((field) => (
              <tr key={field.name}>
                <th scope="row">{t.fieldTitles[field.name]}</th>
                <td>
                  <code>{field.source}</code>
                </td>
                <td>{field.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {notes.map((note) => (
        <p key={note} className="cron-note">
          <Icon name="info" size={16} />
          <span>{note}</span>
        </p>
      ))}
    </section>
  );
}
