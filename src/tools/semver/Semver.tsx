import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import type { RangeProblem } from '../../engines/semver/Range';
import type { VersionProblem } from '../../engines/semver/Version';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { SEMVER_ID } from './definition';
import {
  SEMVER_MODES,
  type SemverMode,
  type SemverSession,
  type SemverState,
} from './SemverSession';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface SemverProps {
  readonly session: SemverSession;
  readonly clipboard: ClipboardAccess | undefined;
}

type Texts = (typeof texts)['en'];

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

function versionProblemText(problem: VersionProblem, t: Texts): string {
  const detail =
    problem.code === 'empty-part' || problem.code === 'missing-part'
      ? (t.partNames[problem.detail] ?? problem.detail)
      : problem.detail;
  return t.problems[problem.code](detail);
}

function rangeProblemText(problem: RangeProblem, t: Texts): string {
  if (problem.code === 'bad-hyphen') return t.rangeProblems.hyphen(problem.term);
  const reason = problem.reason === undefined ? undefined : versionProblemText(problem.reason, t);
  return t.rangeProblems.term(problem.term, reason);
}

/** The semantic versions tool: sort versions, read and bump one, test an npm range. Nothing leaves the page. */
export function Semver({ session, clipboard }: SemverProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { mode } = state;

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function changeMode(next: SemverMode): void {
    session.setMode(next);
    // The address names the mode, never what was typed.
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

  const copyButton = (text: string, which: string, what: string, label?: string) => (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      aria-label={`${copied === which ? t.copied : (label ?? t.copy)} · ${what}`}
      onClick={() => {
        copy(text, which, what);
      }}
    >
      <Icon name={copied === which ? 'check' : 'copy'} size={16} />
      {copied === which ? t.copied : (label ?? t.copy)}
    </button>
  );

  const canClear =
    mode === 'compare'
      ? state.list !== ''
      : mode === 'parse'
        ? state.version !== '' || state.preid !== ''
        : state.rangeText !== '' || state.candidates !== '';

  return (
    <>
      <div className="semver">
        <ToolBand
          toolId={SEMVER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="code"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="semver-work">
          <div className="semver-col">
            <fieldset className="semver-modes">
              <legend className="visually-hidden">{t.modes.legend}</legend>
              {SEMVER_MODES.map((option) => (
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

            <div className="semver-tools">
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  session.loadExample();
                }}
              >
                <Icon name="sparkle" size={16} />
                {t.example}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                disabled={!canClear}
                onClick={() => {
                  session.clear();
                  document.getElementById(`${id}-main`)?.focus();
                }}
              >
                <Icon name="eraser" size={16} />
                {t.clear}
              </button>
            </div>

            {mode === 'compare' && (
              <CompareMode session={session} state={state} t={t} id={id} copyButton={copyButton} />
            )}
            {mode === 'parse' && (
              <ParseMode
                session={session}
                state={state}
                t={t}
                id={id}
                copyButton={copyButton}
                apply={(version) => {
                  session.setVersion(version);
                }}
              />
            )}
            {mode === 'range' && (
              <RangeMode session={session} state={state} t={t} id={id} copyButton={copyButton} />
            )}
          </div>
        </div>
      </div>
      <div className="semver-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

type CopyButton = (text: string, which: string, what: string, label?: string) => React.JSX.Element;

interface ModeProps {
  readonly session: SemverSession;
  readonly state: SemverState;
  readonly t: Texts;
  readonly id: string;
  readonly copyButton: CopyButton;
}

function CompareMode({ session, state, t, id, copyButton }: ModeProps): React.JSX.Element {
  const { compare, direction } = state;
  const c = t.compare;
  return (
    <>
      <section className="semver-card semver-input" aria-label={c.label}>
        <h2>
          <label htmlFor={`${id}-main`}>{c.label}</label>
        </h2>
        <textarea
          id={`${id}-main`}
          className="semver-field"
          rows={6}
          value={state.list}
          placeholder={c.placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-describedby={`${id}-list-hint`}
          onChange={(event) => {
            session.setList(event.target.value);
          }}
        />
        <p className="semver-hint" id={`${id}-list-hint`}>
          {c.hint}
        </p>
      </section>

      {compare.total === 0 ? (
        <p className="semver-hint">{c.none}</p>
      ) : (
        <section className="semver-card" aria-labelledby={`${id}-sorted`}>
          <div className="semver-card-head">
            <h2 id={`${id}-sorted`}>{c.sorted}</h2>
            <div className="semver-select">
              <label htmlFor={`${id}-order`}>{c.order}</label>
              <span className="semver-select-box">
                <select
                  id={`${id}-order`}
                  value={direction}
                  onChange={(event) => {
                    session.setDirection(event.target.value === 'desc' ? 'desc' : 'asc');
                  }}
                >
                  <option value="asc">{c.asc}</option>
                  <option value="desc">{c.desc}</option>
                </select>
                <Icon name="chevron-down" size={16} />
              </span>
            </div>
            {compare.sorted.length > 0 &&
              copyButton(
                compare.sorted.map((entry) => entry.text).join('\n'),
                'list',
                c.listCopied,
                c.copyList,
              )}
          </div>
          {compare.highest !== undefined && (
            <p className="semver-summary">
              {c.summary(compare.sorted.length, compare.highest.text)}
            </p>
          )}
          <ol className="semver-list" aria-labelledby={`${id}-sorted`}>
            {compare.sorted.map((entry, index) => (
              <li key={index}>
                <code>{entry.text}</code>
                {entry === compare.lowest && <span className="semver-tag">{c.lowest}</span>}
                {entry === compare.highest && (
                  <span className="semver-tag is-high">{c.highest}</span>
                )}
                {entry.version.isPrerelease && (
                  <span className="semver-tag is-soft">{c.prerelease}</span>
                )}
              </li>
            ))}
          </ol>
          {compare.invalid.length > 0 && (
            <div className="semver-invalid">
              <h3>{c.invalid}</h3>
              <ul>
                {compare.invalid.map((entry, index) => (
                  <li key={index}>
                    <code>{entry.text}</code>
                    {!entry.ok && <span>{versionProblemText(entry.problem, t)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </>
  );
}

function ParseMode({
  session,
  state,
  t,
  id,
  copyButton,
  apply,
}: ModeProps & { readonly apply: (version: string) => void }): React.JSX.Element {
  const { parse } = state;
  const p = t.parse;
  const none = <span className="semver-none">{p.absent}</span>;
  return (
    <>
      <section className="semver-card semver-input" aria-label={p.label}>
        <h2>
          <label htmlFor={`${id}-main`}>{p.label}</label>
        </h2>
        <input
          id={`${id}-main`}
          className="semver-field"
          type="text"
          value={state.version}
          placeholder={p.placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-invalid={parse.status === 'invalid'}
          aria-describedby={`${id}-problem`}
          onChange={(event) => {
            session.setVersion(event.target.value);
          }}
        />
        <div id={`${id}-problem`}>
          {parse.status === 'invalid' && (
            <p className="semver-error" role="alert">
              <Icon name="alert" size={18} />
              <span>
                {versionProblemText(parse.problem, t)}
                {parse.suggestion !== undefined && (
                  <>
                    {' '}
                    {p.suggestion(parse.suggestion)}{' '}
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => {
                        apply(parse.suggestion ?? '');
                      }}
                    >
                      {p.useSuggestion}
                    </button>
                  </>
                )}
              </span>
            </p>
          )}
        </div>
      </section>

      {parse.status === 'valid' && (
        <>
          <section className="semver-card" aria-labelledby={`${id}-parts`}>
            <h2 id={`${id}-parts`}>{p.parts}</h2>
            <dl className="semver-parts">
              <div>
                <dt>{p.major}</dt>
                <dd>
                  <code>{parse.version.major}</code>
                </dd>
              </div>
              <div>
                <dt>{p.minor}</dt>
                <dd>
                  <code>{parse.version.minor}</code>
                </dd>
              </div>
              <div>
                <dt>{p.patch}</dt>
                <dd>
                  <code>{parse.version.patch}</code>
                </dd>
              </div>
              <div>
                <dt>{p.prerelease}</dt>
                <dd>
                  {parse.version.prerelease.length === 0
                    ? none
                    : parse.version.prerelease.map((identifier, index) => (
                        <code key={index}>{identifier}</code>
                      ))}
                </dd>
              </div>
              <div>
                <dt>{p.build}</dt>
                <dd>
                  {parse.version.build.length === 0 ? (
                    none
                  ) : (
                    <>
                      {parse.version.build.map((identifier, index) => (
                        <code key={index}>{identifier}</code>
                      ))}
                      <small>{p.buildIgnored}</small>
                    </>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <section className="semver-card" aria-labelledby={`${id}-next`}>
            <h2 id={`${id}-next`}>{p.next}</h2>
            <ul className="semver-bumps">
              {parse.bumps.map((bump) => (
                <li key={bump.kind}>
                  <div>
                    <strong>{p.bumps[bump.kind]}</strong>
                    <small>{p.bumpHints[bump.kind]}</small>
                  </div>
                  <code aria-label={p.bumps[bump.kind]}>{bump.result}</code>
                  {copyButton(bump.result, bump.kind, bump.result)}
                </li>
              ))}
            </ul>
            <div className="semver-key">
              <label htmlFor={`${id}-preid`}>{p.preid}</label>
              <input
                id={`${id}-preid`}
                className="semver-field"
                type="text"
                value={state.preid}
                placeholder={p.preidPlaceholder}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                aria-describedby={`${id}-preid-hint`}
                onChange={(event) => {
                  session.setPreid(event.target.value);
                }}
              />
              <p className="semver-hint" id={`${id}-preid-hint`}>
                {parse.preidValid ? p.preidHint : p.preidInvalid}
              </p>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function RangeMode({ session, state, t, id, copyButton }: ModeProps): React.JSX.Element {
  const { range } = state;
  const r = t.range;
  return (
    <>
      <section className="semver-card semver-input" aria-label={r.label}>
        <h2>
          <label htmlFor={`${id}-main`}>{r.label}</label>
        </h2>
        <input
          id={`${id}-main`}
          className="semver-field"
          type="text"
          value={state.rangeText}
          placeholder={r.placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-invalid={range.status === 'invalid'}
          aria-describedby={`${id}-range-hint`}
          onChange={(event) => {
            session.setRangeText(event.target.value);
          }}
        />
        <div id={`${id}-range-hint`}>
          {range.status === 'invalid' ? (
            <p className="semver-error" role="alert">
              <Icon name="alert" size={18} />
              {rangeProblemText(range.problem, t)}
            </p>
          ) : (
            <p className="semver-hint">{r.hint}</p>
          )}
        </div>

        <div className="semver-key">
          <label htmlFor={`${id}-candidates`}>{r.candidates}</label>
          <textarea
            id={`${id}-candidates`}
            className="semver-field"
            rows={5}
            value={state.candidates}
            placeholder={r.candidatesPlaceholder}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-describedby={`${id}-candidates-hint`}
            onChange={(event) => {
              session.setCandidates(event.target.value);
            }}
          />
          <p className="semver-hint" id={`${id}-candidates-hint`}>
            {r.candidatesHint}
          </p>
        </div>
        <label className="semver-check">
          <input
            type="checkbox"
            checked={state.includePrerelease}
            aria-describedby={`${id}-include-hint`}
            onChange={(event) => {
              session.setIncludePrerelease(event.target.checked);
            }}
          />
          <span>
            {r.includePrerelease}
            <small id={`${id}-include-hint`}>{r.includeHint}</small>
          </span>
        </label>
      </section>

      {range.status === 'ok' && (
        <>
          <section className="semver-card" aria-labelledby={`${id}-plain`}>
            <div className="semver-card-head">
              <h2 id={`${id}-plain`}>{r.plain}</h2>
              {copyButton(range.range.toString(), 'range', r.normalCopied, r.copyNormal)}
            </div>
            <p className="semver-normal">
              <span>{r.normal}</span>
              <code>{range.range.toString()}</code>
            </p>
            <ul className="semver-sets">
              {range.range.sets.map((set, index) => (
                <li key={index}>
                  {range.range.sets.length > 1 && <strong>{index === 0 ? r.either : r.or}</strong>}
                  <span>
                    {r.sentence(
                      set.comparators.length === 0
                        ? r.any
                        : set.comparators
                            .map((comparator) =>
                              r.operators[comparator.operator](
                                comparator.toString().replace(/^[<>=]+/, ''),
                              ),
                            )
                            .join(r.joiner),
                    )}
                  </span>
                  <ul className="semver-terms" aria-label={r.terms}>
                    {set.terms.map((term, termIndex) => {
                      const source = term.source === '' ? '*' : term.source;
                      const normal =
                        term.comparators.length === 0
                          ? '*'
                          : term.comparators.map(String).join(' ');
                      return (
                        <li key={termIndex}>
                          <code>{source}</code>
                          {normal !== source && (
                            <>
                              <Icon name="arrow-right" size={14} />
                              <code>{normal}</code>
                            </>
                          )}
                          {term.kind !== 'comparison' && term.kind !== 'exact' && (
                            <small>{r.kinds[term.kind]}</small>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </section>

          {range.check !== undefined && (
            <section className="semver-card" aria-labelledby={`${id}-results`}>
              <div className="semver-card-head">
                <h2 id={`${id}-results`}>{r.results}</h2>
                {range.check.max !== undefined &&
                  copyButton(range.check.max.text, 'max', r.maxCopied, r.copyMax)}
              </div>
              <p className="semver-summary">
                {r.count(range.check.count, range.check.entries.length)}{' '}
                {range.check.max === undefined ? r.noMax : r.max(range.check.max.text)}
              </p>
              <ul className="semver-list">
                {range.check.entries.map((item, index) => (
                  <li
                    key={index}
                    className={
                      !item.entry.ok ? 'is-invalid' : item.satisfied ? 'is-allowed' : 'is-refused'
                    }
                  >
                    <code>{item.entry.text}</code>
                    <span className="semver-verdict">
                      <Icon
                        name={!item.entry.ok ? 'alert' : item.satisfied ? 'check' : 'close'}
                        size={16}
                      />
                      {!item.entry.ok ? r.notVersion : item.satisfied ? r.allowed : r.refused}
                    </span>
                    {range.check?.max === item.entry && (
                      <span className="semver-tag is-high">{t.compare.highest}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
