import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import { splitRows, unifiedRows } from '../../engines/diff/DiffLayout';
import type { InlinePart } from '../../engines/diff/InlineDiff';
import type { JsonDiff, JsonFault } from '../../engines/diff/JsonDiff';
import type { DiffLine, TextDiff } from '../../engines/diff/TextDiff';
import { unifiedPatch } from '../../engines/diff/UnifiedPatch';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { useFileDrop } from '../../ui/useFileDrop';
import { useNarrow } from '../../ui/useNarrow';
import { WorkshopMessages } from '../json-workshop/messages';
import { pathOf } from './aliases';
import { DIFF_ID } from './definition';
import {
  DIFF_MODES,
  DIFF_VIEWS,
  type DiffMode,
  DiffSession,
  type DiffSide,
  type DiffState,
} from './DiffSession';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface DiffProps {
  readonly session: DiffSession;
  readonly clipboard: ClipboardAccess | undefined;
}

type Texts = (typeof texts)['en'];

const SIDES: readonly DiffSide[] = ['old', 'new'];

/** How long "Copied" stays on the button. */
const COPIED_MS = 2000;

function counter(locale: Locale): (n: number) => string {
  const format = new Intl.NumberFormat(locale);
  return (n) => format.format(n);
}

function lineCount(text: string): number {
  if (text === '') return 0;
  const breaks = text.match(/\r\n|\r|\n/g)?.length ?? 0;
  return /[\r\n]$/.test(text) ? breaks : breaks + 1;
}

/** The sentence read out when a comparison comes in. */
function summaryOf(state: DiffState, t: Texts, count: (n: number) => string): string {
  const { outcome } = state;
  if (outcome === undefined) return '';
  if (outcome.mode === 'text') {
    const { diff } = outcome;
    if (diff.identical) return ignoring(state) ? t.identicalIgnoring : t.identical;
    const { added, removed, changed } = diff.stats;
    return t.summary(count(added), count(removed), count(changed));
  }
  const { diff } = outcome;
  if (diff.status !== 'done') return '';
  if (diff.changes.length === 0) return t.json.same;
  const { added, removed, changed } = diff.stats;
  return t.json.summary(count(added), count(removed), count(changed));
}

function ignoring(state: DiffState): boolean {
  return state.options.ignoreWhitespace || state.options.ignoreCase;
}

/**
 * The diff checker: two texts or two JSON documents, pasted or opened, compared in a worker
 * as they change; side by side or in one column, with the patch to copy. Nothing is kept.
 */
export function Diff({ session, clipboard }: DiffProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const narrow = useNarrow();
  const count = useMemo(() => counter(locale), [locale]);
  // Copies of the patch made since the comparison it was made for, to announce each one.
  const [copies, setCopies] = useState({ summary: '', count: 0 });
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { mode, outcome } = state;

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  const summary = summaryOf(state, t, count);
  // The comparison is read out when it comes in; a copy of the patch, when it is made. A
  // copy made again gets a no-break space more or less, so screen readers read it again.
  const status =
    copies.summary === summary && copies.count > 0
      ? `${t.patchCopied}${copies.count % 2 === 0 ? '\u00a0' : ''}`
      : summary;

  function changeMode(next: DiffMode): void {
    session.setMode(next);
    // The address names the mode, never the texts.
    replacePath(pathOf(next));
  }

  function copyPatch(diff: TextDiff): void {
    if (clipboard === undefined) return;
    const patch = unifiedPatch(diff, {
      oldName: `a/${state.names.old ?? 'original'}`,
      newName: `b/${state.names.new ?? 'changed'}`,
    });
    clipboard.writeText(patch).then(
      () => {
        setCopied(true);
        setCopies((previous) => ({
          summary,
          count: previous.summary === summary ? previous.count + 1 : 1,
        }));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(false);
        }, COPIED_MS);
      },
      () => undefined,
    );
  }

  const jsonFaults: Partial<Record<DiffSide, JsonFault>> =
    outcome?.mode === 'json' && outcome.diff.status === 'invalid' ? outcome.diff : {};
  const notice = state.notice;
  const textDiff = outcome?.mode === 'text' ? outcome.diff : undefined;

  return (
    <>
      <div className="diff">
        <ToolBand
          toolId={DIFF_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="copy"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="diff-work">
          <div className="diff-col">
            <div className="diff-bar">
              <fieldset className="diff-seg diff-modes">
                <legend className="visually-hidden">{t.modes.legend}</legend>
                {DIFF_MODES.map((option) => (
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
                    <Icon name={option === 'text' ? 'type' : 'braces'} size={18} />
                    {t.modes[option]}
                  </label>
                ))}
              </fieldset>
              <div className="diff-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  disabled={state.old === '' && state.new === ''}
                  onClick={() => {
                    session.swap();
                  }}
                >
                  <Icon name="swap" size={16} />
                  {t.swap}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  disabled={state.old === '' && state.new === ''}
                  onClick={() => {
                    session.clear();
                    document.getElementById(`${id}-old`)?.focus();
                  }}
                >
                  <Icon name="eraser" size={16} />
                  {t.clear}
                </button>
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
              </div>
            </div>

            <div className="diff-inputs">
              {SIDES.map((side) => (
                <TextInput
                  key={side}
                  id={`${id}-${side}`}
                  side={side}
                  state={state}
                  session={session}
                  fault={jsonFaults[side]}
                  locale={locale}
                  count={count}
                />
              ))}
            </div>

            {notice !== undefined && (
              <p className="diff-error" role="alert">
                <Icon name="alert" size={18} />
                {'side' in notice ? t.notices[notice.code](notice.name) : t.failures[notice.code]}
              </p>
            )}

            {mode === 'text' && (
              <div className="diff-options" role="group" aria-label={t.options}>
                <label className="diff-check">
                  <input
                    type="checkbox"
                    checked={state.options.ignoreWhitespace}
                    onChange={(event) => {
                      session.setOptions({ ignoreWhitespace: event.target.checked });
                    }}
                  />
                  {t.ignoreWhitespace}
                </label>
                <label className="diff-check">
                  <input
                    type="checkbox"
                    checked={state.options.ignoreCase}
                    onChange={(event) => {
                      session.setOptions({ ignoreCase: event.target.checked });
                    }}
                  />
                  {t.ignoreCase}
                </label>
                <fieldset className="diff-choice">
                  <legend>{t.granularity}</legend>
                  <span className="diff-seg">
                    {(['word', 'char'] as const).map((option) => (
                      <label key={option}>
                        <input
                          type="radio"
                          name={`${id}-granularity`}
                          checked={state.options.granularity === option}
                          onChange={() => {
                            session.setOptions({ granularity: option });
                          }}
                        />
                        {t.granularities[option]}
                      </label>
                    ))}
                  </span>
                </fieldset>
                {!narrow && (
                  <fieldset className="diff-choice">
                    <legend>{t.view}</legend>
                    <span className="diff-seg">
                      {DIFF_VIEWS.map((option) => (
                        <label key={option}>
                          <input
                            type="radio"
                            name={`${id}-view`}
                            checked={state.view === option}
                            onChange={() => {
                              session.setView(option);
                            }}
                          />
                          {t.views[option]}
                        </label>
                      ))}
                    </span>
                  </fieldset>
                )}
              </div>
            )}

            <section
              className="diff-card diff-results"
              aria-labelledby={`${id}-results`}
              aria-busy={state.pending}
            >
              <div className="diff-card-head">
                <h2 id={`${id}-results`}>{t.results}</h2>
                {textDiff !== undefined && !textDiff.identical && (
                  <>
                    <Stats stats={textDiff.stats} t={t} count={count} />
                    {clipboard !== undefined && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        onClick={() => {
                          copyPatch(textDiff);
                        }}
                      >
                        <Icon name={copied ? 'check' : 'copy'} size={16} />
                        {copied ? t.copied : t.copyPatch}
                      </button>
                    )}
                  </>
                )}
                {outcome?.mode === 'json' && outcome.diff.status === 'done' && (
                  <Stats stats={outcome.diff.stats} t={t} count={count} />
                )}
              </div>
              {outcome === undefined ? (
                <p className="diff-message">{state.pending ? t.comparing : t.waiting}</p>
              ) : outcome.mode === 'text' ? (
                <TextResult
                  diff={outcome.diff}
                  state={state}
                  session={session}
                  unified={narrow || state.view === 'unified'}
                  t={t}
                  count={count}
                />
              ) : (
                <JsonResult diff={outcome.diff} t={t} count={count} />
              )}
            </section>
          </div>
        </div>
      </div>
      <div className="diff-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

interface TextInputProps {
  readonly id: string;
  readonly side: DiffSide;
  readonly state: DiffState;
  readonly session: DiffSession;
  readonly fault: JsonFault | undefined;
  readonly locale: Locale;
  readonly count: (n: number) => string;
}

/** One of the two texts: typed, pasted, opened or dropped. */
function TextInput({
  id,
  side,
  state,
  session,
  fault,
  locale,
  count,
}: TextInputProps): React.JSX.Element {
  const t = texts[locale];
  const open = (files: File[]): void => {
    const file = files[0];
    if (file !== undefined) void session.openFile(side, file);
  };
  const { dragging, handlers } = useFileDrop(open, false);
  const text = state[side];
  const name = state.names[side];
  const lines = lineCount(text);
  return (
    // Dropping a file is a shortcut; "Open a file" does the same with a keyboard.
    <div className={`diff-card diff-input${dragging ? ' is-dragging' : ''}`} {...handlers}>
      <div className="diff-card-head">
        <h2>
          <label htmlFor={id}>{t.sides[side]}</label>
        </h2>
        {name !== undefined && (
          <span className="diff-file-name" title={name}>
            {name}
          </span>
        )}
        <label className="btn btn-ghost btn-small diff-open" htmlFor={`${id}-file`}>
          <Icon name="upload" size={16} />
          {t.openFile}
        </label>
        <input
          id={`${id}-file`}
          className="visually-hidden"
          type="file"
          aria-label={t.openFileOn(t.sides[side])}
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            open(files);
          }}
        />
      </div>
      <textarea
        id={id}
        className="diff-field"
        rows={8}
        value={text}
        placeholder={t.placeholders[side]}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        wrap="off"
        aria-describedby={`${id}-hint`}
        aria-invalid={fault !== undefined}
        onChange={(event) => {
          session.setText(side, event.target.value);
        }}
      />
      {fault === undefined ? (
        <p className="diff-hint" id={`${id}-hint`}>
          {t.lines(count(lines), lines === 1 || (locale === 'fr' && lines === 0))}
        </p>
      ) : (
        <p className="diff-error" id={`${id}-hint`} role="alert">
          <Icon name="alert" size={18} />
          {t.json.fault(t.sides[side], faultText(fault, locale))}
        </p>
      )}
    </div>
  );
}

function faultText(fault: JsonFault, locale: Locale): string {
  const t = texts[locale];
  if (fault.code !== 'syntax') return fault.code === 'too-large' ? t.json.tooLarge : t.json.tooDeep;
  const messages = new WorkshopMessages(locale);
  return `${messages.position(fault.issue)} · ${messages.issue(fault.issue)}`;
}

interface StatsProps {
  readonly stats: { readonly added: number; readonly removed: number; readonly changed: number };
  readonly t: Texts;
  readonly count: (n: number) => string;
}

function Stats({ stats, t, count }: StatsProps): React.JSX.Element {
  return (
    <ul className="diff-stats">
      <li className="is-added">{t.stats.added(count(stats.added))}</li>
      <li className="is-removed">{t.stats.removed(count(stats.removed))}</li>
      <li className="is-changed">{t.stats.changed(count(stats.changed))}</li>
    </ul>
  );
}

interface TextResultProps {
  readonly diff: TextDiff;
  readonly state: DiffState;
  readonly session: DiffSession;
  readonly unified: boolean;
  readonly t: Texts;
  readonly count: (n: number) => string;
}

/** The rows of a comparison of texts, a page of them at a time. */
function TextResult({
  diff,
  state,
  session,
  unified,
  t,
  count,
}: TextResultProps): React.JSX.Element {
  const folding = useMemo(() => ({ context: 3, expanded: state.expanded }), [state.expanded]);
  const rows = useMemo(
    () => (unified ? unifiedRows(diff, folding) : splitRows(diff, folding)),
    [diff, folding, unified],
  );
  if (diff.identical) {
    return (
      <p className="diff-message is-same">
        <Icon name="check" size={18} />
        {ignoring(state) ? t.identicalIgnoring : t.identical}
      </p>
    );
  }
  const shown = rows.slice(0, state.rowLimit);
  const fold = (row: { id: number; count: number }, span: number): React.JSX.Element => (
    <tr key={`fold-${String(row.id)}`} className="diff-fold">
      <td colSpan={span}>
        <button
          type="button"
          onClick={() => {
            session.expand(row.id);
          }}
        >
          {t.fold(count(row.count), row.count === 1)}
        </button>
      </td>
    </tr>
  );
  return (
    <>
      {diff.finalNewline.old !== diff.finalNewline.new && !state.options.ignoreWhitespace && (
        <p className="diff-hint">{t.finalNewline}</p>
      )}
      <table className={`diff-table ${unified ? 'is-unified' : 'is-split'}`}>
        <thead className="visually-hidden">
          {unified ? (
            <tr>
              <th scope="col">{`${t.lineLabel} · ${t.sides.old}`}</th>
              <th scope="col">{`${t.lineLabel} · ${t.sides.new}`}</th>
              <th scope="col">{t.json.kind}</th>
              <th scope="col">{t.textColumn}</th>
            </tr>
          ) : (
            <tr>
              <th scope="col">{t.lineLabel}</th>
              <th scope="col">{t.sides.old}</th>
              <th scope="col">{t.lineLabel}</th>
              <th scope="col">{t.sides.new}</th>
            </tr>
          )}
        </thead>
        <tbody>
          {unified
            ? (shown as ReturnType<typeof unifiedRows>).map((row, index) => {
                if (row.kind === 'fold') return fold(row, 4);
                const tone =
                  row.kind === 'removed' ? 'is-removed' : row.kind === 'added' ? 'is-added' : '';
                const line = row.kind === 'added' ? row.new : row.old;
                return (
                  <tr key={index} className={tone}>
                    <td className="diff-num">{row.kind === 'added' ? '' : row.old.number}</td>
                    <td className="diff-num">{row.kind === 'removed' ? '' : row.new.number}</td>
                    <td className="diff-sign">
                      {row.kind !== 'same' && (
                        <>
                          <span aria-hidden="true">{row.kind === 'removed' ? '−' : '+'}</span>
                          <span className="visually-hidden">{t.signs[row.kind]}</span>
                        </>
                      )}
                    </td>
                    <td className="diff-code">
                      <LineText line={line} mark={row.kind === 'added' ? 'ins' : 'del'} />
                    </td>
                  </tr>
                );
              })
            : (shown as ReturnType<typeof splitRows>).map((row, index) => {
                if (row.kind === 'fold') return fold(row, 4);
                if (row.kind === 'same') {
                  return (
                    <tr key={index}>
                      <td className="diff-num">{row.old.number}</td>
                      <td className="diff-code">{row.old.text}</td>
                      <td className="diff-num">{row.new.number}</td>
                      <td className="diff-code">{row.new.text}</td>
                    </tr>
                  );
                }
                return (
                  <tr key={index}>
                    <SplitCells line={row.old} tone="is-removed" t={t} />
                    <SplitCells line={row.new} tone="is-added" t={t} />
                  </tr>
                );
              })}
        </tbody>
      </table>
      {rows.length > shown.length && (
        <div className="diff-more">
          <span>{t.rowsShown(count(shown.length), count(rows.length))}</span>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              session.showMore();
            }}
          >
            {t.showMore(count(Math.min(rows.length - shown.length, DiffSession.ROWS_SHOWN)))}
          </button>
        </div>
      )}
    </>
  );
}

function SplitCells({
  line,
  tone,
  t,
}: {
  readonly line: DiffLine | undefined;
  readonly tone: 'is-removed' | 'is-added';
  readonly t: Texts;
}): ReactNode {
  if (line === undefined) {
    return (
      <>
        <td className="diff-num is-blank" />
        <td className="diff-code is-blank" />
      </>
    );
  }
  return (
    <>
      <td className={`diff-num ${tone}`}>{line.number}</td>
      <td className={`diff-code ${tone}`}>
        <span className="visually-hidden">
          {tone === 'is-removed' ? t.signs.removed : t.signs.added}{' '}
        </span>
        <LineText line={line} mark={tone === 'is-removed' ? 'del' : 'ins'} />
      </td>
    </>
  );
}

/** A line, its changed parts marked as deleted or inserted text. */
function LineText({
  line,
  mark,
}: {
  readonly line: DiffLine;
  readonly mark: 'del' | 'ins';
}): ReactNode {
  if (line.parts === undefined) return line.text;
  const Mark = mark;
  return line.parts.map((part: InlinePart, index) =>
    part.changed ? <Mark key={index}>{part.text}</Mark> : part.text,
  );
}

interface JsonResultProps {
  readonly diff: JsonDiff;
  readonly t: Texts;
  readonly count: (n: number) => string;
}

function JsonResult({ diff, t, count }: JsonResultProps): React.JSX.Element | null {
  if (diff.status === 'empty') return <p className="diff-message">{t.waiting}</p>;
  // The fault shows under the side that has it.
  if (diff.status === 'invalid') return null;
  if (diff.changes.length === 0) {
    return (
      <p className="diff-message is-same">
        <Icon name="check" size={18} />
        {t.json.same}
      </p>
    );
  }
  const total = diff.stats.added + diff.stats.removed + diff.stats.changed;
  return (
    <>
      <ul className="diff-json">
        {diff.changes.map((change, index) => (
          <li key={index}>
            <code className="diff-path">{change.path}</code>
            <span className={`diff-kind is-${change.kind}`}>{t.json.kinds[change.kind]}</span>
            {change.old === undefined ? (
              <span />
            ) : (
              <code className="diff-old" aria-label={`${t.json.old} ${change.old}`}>
                {change.old}
              </code>
            )}
            {change.new === undefined ? (
              <span />
            ) : (
              <code className="diff-new" aria-label={`${t.json.new} ${change.new}`}>
                {change.new}
              </code>
            )}
          </li>
        ))}
      </ul>
      {total > diff.changes.length && (
        <p className="diff-hint">{t.json.firstOnly(count(diff.changes.length), count(total))}</p>
      )}
    </>
  );
}
