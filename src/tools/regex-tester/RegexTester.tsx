import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import { REGEX_FLAGS } from '../../engines/regex/RegexCompiler';
import { REGEX_LIBRARY } from '../../engines/regex/RegexLibrary';
import type { RegexMatch, RegexRun } from '../../engines/regex/RegexRunner';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { REGEX_TESTER_ID } from './definition';
import { sentenceOf } from './explanation';
import {
  RESULT_VIEWS,
  listItems,
  type RegexPanel,
  type RegexSession,
  type RegexState,
  type ResultView,
} from './RegexSession';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface RegexTesterProps {
  readonly session: RegexSession;
  readonly clipboard: ClipboardAccess | undefined;
}

type Texts = (typeof texts)['en'];

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;
/** The most matches lit in the text, rows in the table and parts listed: the page stays quick. */
const HIGHLIGHT_LIMIT = 5000;
const TABLE_LIMIT = 500;
const PARTS_LIMIT = 1000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/** The text behind the field, with the matches lit; it scrolls with the field. */
function Highlights({
  text,
  matches,
  backdrop,
}: {
  readonly text: string;
  readonly matches: readonly RegexMatch[];
  readonly backdrop: React.RefObject<HTMLDivElement | null>;
}): React.JSX.Element {
  const pieces: React.ReactNode[] = [];
  let at = 0;
  matches.slice(0, HIGHLIGHT_LIMIT).forEach((match, index) => {
    // While a newer run is on its way, the older matches may go past the text.
    const start = Math.min(match.index, text.length);
    const end = Math.min(match.end, text.length);
    if (start < at) return;
    if (start > at) pieces.push(text.slice(at, start));
    const kind = `${index % 2 === 1 ? ' is-odd' : ''}${start === end ? ' is-empty' : ''}`;
    pieces.push(
      <mark key={index} className={`regex-hit${kind}`}>
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  });
  pieces.push(text.slice(at), '\n');
  return (
    <div className="regex-backdrop" aria-hidden="true" ref={backdrop}>
      {pieces}
    </div>
  );
}

function MatchText({ text, t }: { readonly text: string; readonly t: Texts }) {
  return text === '' ? <em className="regex-empty">{t.empty}</em> : <code>{text}</code>;
}

function MatchesTable({ run, t }: { readonly run: RegexRun; readonly t: Texts }) {
  const shown = run.matches.slice(0, TABLE_LIMIT);
  const grouped = run.matches.some((match) => match.groups.length > 0);
  return (
    <>
      <div className="regex-table-wrap">
        <table className="regex-table">
          <thead>
            <tr>
              <th scope="col">{t.table.number}</th>
              <th scope="col">{t.table.position}</th>
              <th scope="col">{t.table.match}</th>
              {grouped && <th scope="col">{t.table.groups}</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((match, index) => (
              <tr key={index}>
                <td>{index + 1}</td>
                <td className="regex-num">
                  {match.index}–{match.end}
                </td>
                <td>
                  <MatchText text={match.text} t={t} />
                </td>
                {grouped && (
                  <td>
                    <dl className="regex-groups">
                      {match.groups.map((group) => (
                        <div key={group.number}>
                          <dt>{t.group(group.number, group.name)}</dt>
                          <dd>
                            {group.text === undefined ? (
                              <em className="regex-empty">{t.notTaken}</em>
                            ) : (
                              <>
                                <MatchText text={group.text} t={t} />{' '}
                                <small className="regex-num">
                                  {group.index}–{group.end}
                                </small>
                              </>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {run.matches.length > TABLE_LIMIT && (
        <p className="regex-hint">{t.tableLimit(TABLE_LIMIT, run.matches.length)}</p>
      )}
    </>
  );
}

/**
 * The regex tester: a pattern and its flags, a text where every match lights up as it is
 * typed, then the matches and their groups, the text replaced, split, or the matches as a
 * list. The pattern runs in a worker, which is stopped when it takes too long.
 */
export function RegexTester({ session, clipboard }: RegexTesterProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const backdrop = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const tabRefs = useRef(new Map<ResultView, HTMLButtonElement>());
  const { result, problem, failure, view, panel } = state;

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  // The lit text follows the field when it scrolls, and when new matches come.
  useEffect(() => {
    if (backdrop.current !== null && field.current !== null) {
      backdrop.current.scrollTop = field.current.scrollTop;
    }
  }, [result, state.text]);

  function copy(text: string, which: string, name: string): void {
    if (clipboard === undefined) return;
    clipboard.writeText(text).then(
      () => {
        setCopied(which);
        setStatus((previous) => nextStatus(previous, t.copiedStatus(name)));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(null);
        }, COPIED_MS);
      },
      () => undefined,
    );
  }

  function copyButton(which: string, name: string, text: string, label = t.copy) {
    return (
      <button
        type="button"
        className="btn btn-ghost btn-small"
        aria-label={`${copied === which ? t.copied : label} · ${name}`}
        disabled={clipboard === undefined}
        onClick={() => {
          copy(text, which, name);
        }}
      >
        <Icon name={copied === which ? 'check' : 'copy'} size={16} />
        {copied === which ? t.copied : label}
      </button>
    );
  }

  function showView(next: ResultView): void {
    session.setView(next);
    // The address names what is shown, never the pattern nor the text.
    if (session.getState().panel === undefined) replacePath(pathOf(next));
  }

  function togglePanel(next: RegexPanel): void {
    session.togglePanel(next);
    const shown = session.getState();
    replacePath(pathOf(shown.panel ?? shown.view));
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>): void {
    const index = RESULT_VIEWS.indexOf(view);
    const count = RESULT_VIEWS.length;
    const next =
      event.key === 'ArrowRight'
        ? RESULT_VIEWS[(index + 1) % count]
        : event.key === 'ArrowLeft'
          ? RESULT_VIEWS[(index - 1 + count) % count]
          : event.key === 'Home'
            ? RESULT_VIEWS[0]
            : event.key === 'End'
              ? RESULT_VIEWS[count - 1]
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    showView(next);
    tabRefs.current.get(next)?.focus();
  }

  const global = state.flags.includes('g');
  const canClear = state.source !== '' || state.text !== '' || state.replacement !== '';

  return (
    <>
      <div className="regex">
        <ToolBand
          toolId={REGEX_TESTER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="regex"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="regex-work">
          <div className="regex-col">
            <section className="regex-card regex-input" aria-labelledby={`${id}-pattern-title`}>
              <div className="regex-card-head">
                <h2 id={`${id}-pattern-title`}>
                  <label htmlFor={`${id}-pattern`}>{t.pattern}</label>
                </h2>
                <div className="regex-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    aria-expanded={panel === 'library'}
                    aria-controls={`${id}-panel`}
                    onClick={() => {
                      togglePanel('library');
                    }}
                  >
                    <Icon name="tiles" size={16} />
                    {t.library}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    aria-expanded={panel === 'escape'}
                    aria-controls={`${id}-panel`}
                    onClick={() => {
                      togglePanel('escape');
                    }}
                  >
                    <Icon name="braces" size={16} />
                    {t.escape}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    disabled={!canClear}
                    onClick={() => {
                      session.clear();
                      document.getElementById(`${id}-pattern`)?.focus();
                    }}
                  >
                    <Icon name="eraser" size={16} />
                    {t.clear}
                  </button>
                </div>
              </div>
              <div className={`regex-pattern${problem === undefined ? '' : ' is-invalid'}`}>
                <span className="regex-slash" aria-hidden="true">
                  /
                </span>
                <input
                  id={`${id}-pattern`}
                  type="text"
                  value={state.source}
                  placeholder={t.patternPlaceholder}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  aria-invalid={problem !== undefined}
                  aria-describedby={problem === undefined ? undefined : `${id}-problem`}
                  onChange={(event) => {
                    session.setSource(event.target.value);
                  }}
                />
                <span className="regex-slash" aria-hidden="true">
                  /{state.flags}
                </span>
                {state.literal !== undefined &&
                  copyButton('literal', t.pattern, state.literal, t.copyPattern)}
              </div>
              {problem !== undefined && (
                <div className="regex-error" id={`${id}-problem`} role="alert">
                  <Icon name="alert" size={18} />
                  <p>
                    {t.problems[problem.code]}
                    <small>{t.browserSays(problem.detail)}</small>
                  </p>
                </div>
              )}
              <fieldset className="regex-flags">
                <legend>{t.flagsLegend}</legend>
                {REGEX_FLAGS.map((flag) => (
                  <label key={flag} title={t.flags[flag].hint}>
                    <input
                      type="checkbox"
                      checked={state.flags.includes(flag)}
                      aria-describedby={`${id}-flag-${flag}`}
                      onChange={() => {
                        session.toggleFlag(flag);
                      }}
                    />
                    <code>{flag}</code>
                    {t.flags[flag].name}
                    <span className="visually-hidden" id={`${id}-flag-${flag}`}>
                      {t.flags[flag].hint}
                    </span>
                  </label>
                ))}
              </fieldset>
            </section>

            {panel !== undefined && (
              <div id={`${id}-panel`}>
                {panel === 'library' ? (
                  <section className="regex-card" aria-labelledby={`${id}-library`}>
                    <div className="regex-card-head">
                      <h2 id={`${id}-library`}>{t.library}</h2>
                    </div>
                    <ul className="regex-library">
                      {REGEX_LIBRARY.map((entry) => (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => {
                              session.loadPattern(entry.id);
                              replacePath(pathOf(session.getState().view));
                              document.getElementById(`${id}-pattern`)?.focus();
                            }}
                          >
                            <strong>{t.entries[entry.id].name}</strong>
                            <span>{t.entries[entry.id].description}</span>
                            <code>
                              /{entry.source}/{entry.flags}
                            </code>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : (
                  <section className="regex-card" aria-labelledby={`${id}-escape`}>
                    <div className="regex-card-head">
                      <h2 id={`${id}-escape`}>
                        <label htmlFor={`${id}-escape-field`}>{t.escapeText}</label>
                      </h2>
                    </div>
                    <textarea
                      id={`${id}-escape-field`}
                      className="regex-field"
                      rows={2}
                      value={state.escapeText}
                      placeholder={t.escapePlaceholder}
                      spellCheck={false}
                      autoComplete="off"
                      aria-describedby={`${id}-escape-hint`}
                      onChange={(event) => {
                        session.setEscapeText(event.target.value);
                      }}
                    />
                    <p className="regex-hint" id={`${id}-escape-hint`}>
                      {t.escapeHint}
                    </p>
                    {state.escaped !== '' && (
                      <div className="regex-out">
                        <div className="regex-card-head">
                          <h3>{t.escaped}</h3>
                          <div className="regex-actions">
                            {copyButton('escaped', t.escaped, state.escaped)}
                            <button
                              type="button"
                              className="btn btn-primary btn-small"
                              onClick={() => {
                                session.useEscaped();
                                replacePath(pathOf(session.getState().view));
                                document.getElementById(`${id}-pattern`)?.focus();
                              }}
                            >
                              {t.useEscaped}
                            </button>
                          </div>
                        </div>
                        <code className="regex-code" aria-label={t.escaped}>
                          {state.escaped}
                        </code>
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}

            <section className="regex-card" aria-labelledby={`${id}-text-title`}>
              <div className="regex-card-head">
                <h2 id={`${id}-text-title`}>
                  <label htmlFor={`${id}-text`}>{t.text}</label>
                </h2>
              </div>
              <div className="regex-text-wrap">
                <Highlights
                  text={state.text}
                  matches={problem === undefined ? (result?.matches ?? []) : []}
                  backdrop={backdrop}
                />
                <textarea
                  id={`${id}-text`}
                  ref={field}
                  className="regex-text"
                  rows={6}
                  value={state.text}
                  placeholder={t.textPlaceholder}
                  spellCheck={false}
                  autoComplete="off"
                  aria-describedby={`${id}-count`}
                  onChange={(event) => {
                    session.setText(event.target.value);
                  }}
                  onScroll={(event) => {
                    if (backdrop.current !== null) {
                      backdrop.current.scrollTop = event.currentTarget.scrollTop;
                    }
                  }}
                />
              </div>
              <Count state={state} id={`${id}-count`} t={t} />
              {result !== undefined && !global && (
                <div className="regex-first-only">
                  <p className="regex-hint">{t.firstOnly}</p>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      session.toggleFlag('g');
                    }}
                  >
                    {t.addGlobal}
                  </button>
                </div>
              )}
              {failure !== undefined && (
                <p className="regex-failure" role="alert">
                  <Icon name="alert" size={18} />
                  {failure.code === 'timeout'
                    ? t.failures.timeout((failure.limitMs / 1000).toLocaleString(locale))
                    : t.failures[failure.code]}
                </p>
              )}
            </section>

            {result !== undefined && (
              <section className="regex-card regex-results" aria-label={t.results}>
                <div className="regex-tabs" role="tablist" aria-label={t.results}>
                  {RESULT_VIEWS.map((value) => (
                    <button
                      key={value}
                      ref={(element) => {
                        if (element === null) tabRefs.current.delete(value);
                        else tabRefs.current.set(value, element);
                      }}
                      type="button"
                      role="tab"
                      id={`${id}-tab-${value}`}
                      className="regex-tab"
                      aria-selected={view === value}
                      aria-controls={`${id}-view`}
                      tabIndex={view === value ? 0 : -1}
                      onKeyDown={onTabKey}
                      onClick={() => {
                        showView(value);
                      }}
                    >
                      {t.views[value]}
                    </button>
                  ))}
                </div>
                <div
                  className="regex-view"
                  id={`${id}-view`}
                  role="tabpanel"
                  aria-labelledby={`${id}-tab-${view}`}
                >
                  <ResultViewPanel
                    state={state}
                    run={result}
                    session={session}
                    t={t}
                    copyButton={copyButton}
                  />
                </div>
              </section>
            )}

            {state.tokens.length > 0 && (
              <section className="regex-card" aria-labelledby={`${id}-explain`}>
                <div className="regex-card-head">
                  <h2 id={`${id}-explain`}>{t.explain.title}</h2>
                </div>
                <ol className="regex-explain">
                  {state.tokens.map((token) => (
                    <li
                      key={token.start}
                      className={token.node.kind === 'quantifier' ? 'is-quantifier' : undefined}
                      style={{ '--depth': Math.min(token.depth, 8) } as React.CSSProperties}
                    >
                      <code>{state.source.slice(token.start, token.end)}</code>
                      <span>{sentenceOf(token.node, state.flags, t)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>
      </div>
      <div className="regex-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

function Count({
  state,
  id,
  t,
}: {
  readonly state: RegexState;
  readonly id: string;
  readonly t: Texts;
}): React.JSX.Element {
  const { result, problem, pending, source } = state;
  let text = '';
  if (source === '') text = t.noPattern;
  else if (problem !== undefined) text = '';
  else if (result !== undefined) {
    text = t.count(result.matches.length);
    if (result.truncated) text = `${text}. ${t.truncated(result.matches.length)}`;
  } else if (pending) text = t.running;
  return (
    <p className={`regex-count${pending ? ' is-pending' : ''}`} id={id} aria-live="polite">
      {text}
    </p>
  );
}

function ResultViewPanel({
  state,
  run,
  session,
  t,
  copyButton,
}: {
  readonly state: RegexState;
  readonly run: RegexRun;
  readonly session: RegexSession;
  readonly t: Texts;
  readonly copyButton: (which: string, name: string, text: string) => React.JSX.Element;
}): React.JSX.Element {
  const id = useId();
  switch (state.view) {
    case 'matches':
      return run.matches.length === 0 ? (
        <p className="regex-hint">{t.count(0)}</p>
      ) : (
        <MatchesTable run={run} t={t} />
      );
    case 'replace':
      return (
        <div className="regex-stack">
          <label htmlFor={`${id}-replacement`}>{t.replacement}</label>
          <input
            id={`${id}-replacement`}
            className="regex-field"
            type="text"
            value={state.replacement}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-describedby={`${id}-replacement-hint`}
            onChange={(event) => {
              session.setReplacement(event.target.value);
            }}
          />
          <p className="regex-hint" id={`${id}-replacement-hint`}>
            {t.replacementHint}
          </p>
          <div className="regex-card-head">
            <h3>{t.replaced}</h3>
            {copyButton('replaced', t.replaced, run.replaced)}
          </div>
          <pre className="regex-pre" aria-label={t.replaced}>
            {run.replaced}
          </pre>
        </div>
      );
    case 'split': {
      const shown = run.parts.slice(0, PARTS_LIMIT);
      return (
        <div className="regex-stack">
          <div className="regex-card-head">
            <h3>{t.parts(run.parts.length)}</h3>
            {copyButton('parts', t.partsName, run.parts.join('\n'))}
          </div>
          {state.groups.length > 0 && <p className="regex-hint">{t.splitGroups}</p>}
          <ol className="regex-parts" aria-label={t.partsName}>
            {shown.map((part, index) => (
              <li key={index}>
                <MatchText text={part} t={t} />
              </li>
            ))}
          </ol>
          {run.parts.length > PARTS_LIMIT && (
            <p className="regex-hint">{t.partsLimit(PARTS_LIMIT)}</p>
          )}
        </div>
      );
    }
    case 'list': {
      const items = listItems(run, state.listGroup, state.listUnique);
      return (
        <div className="regex-stack">
          <div className="regex-list-options">
            <div className="regex-select">
              <label htmlFor={`${id}-take`}>{t.take}</label>
              <span className="regex-select-box">
                <select
                  id={`${id}-take`}
                  value={state.listGroup}
                  onChange={(event) => {
                    session.setListGroup(Number(event.target.value));
                  }}
                >
                  <option value={0}>{t.wholeMatch}</option>
                  {state.groups.map((group) => (
                    <option key={group.number} value={group.number}>
                      {t.group(group.number, group.name)}
                    </option>
                  ))}
                </select>
                <Icon name="chevron-down" size={16} />
              </span>
            </div>
            <label className="regex-check">
              <input
                type="checkbox"
                checked={state.listUnique}
                onChange={(event) => {
                  session.setListUnique(event.target.checked);
                }}
              />
              {t.unique}
            </label>
          </div>
          <div className="regex-card-head">
            <h3>{t.items(items.length)}</h3>
            {copyButton('list', t.listName, items.join('\n'))}
          </div>
          <pre className="regex-pre" aria-label={t.listName}>
            {items.join('\n')}
          </pre>
        </div>
      );
    }
  }
}
