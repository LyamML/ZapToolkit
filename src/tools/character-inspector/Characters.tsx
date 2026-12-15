import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import { markOf, type CharacterKind } from '../../engines/unicode/CharacterKinds';
import { nameOf } from '../../engines/unicode/CharacterNames';
import { formatCodePoint } from '../../engines/unicode/CodePoint';
import type { ScriptName } from '../../engines/unicode/ConfusableScanner';
import type { CleanAction, LineEnding, NormalForm } from '../../engines/unicode/TextCleaner';
import type { CharacterRow, VisibleSegment } from '../../engines/unicode/TextInspector';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { CHARACTERS_ID } from './definition';
import { hexBytes, hexUnits, KIND_BADGE, toneOf } from './format';
import {
  CHARACTER_MODES,
  TABLE_PAGE,
  VISIBLE_PAGE,
  type CharacterMode,
  type CharactersSession,
  type CharactersState,
} from './CharactersSession';
import { editRaw, insertRaw, toRawOffset } from './rawText';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface CharactersProps {
  readonly session: CharactersSession;
  readonly clipboard: ClipboardAccess | undefined;
}

type Texts = (typeof texts)['en'];

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** How many lookalikes and mixed words the page lists. */
const LISTED = 10;

const NORMAL_FORMS: readonly NormalForm[] = ['NFC', 'NFD', 'NFKC', 'NFKD'];
const LINE_ENDINGS: readonly LineEnding[] = ['lf', 'crlf', 'cr'];
const FIGURES = ['graphemes', 'codePoints', 'utf16Units', 'utf8Bytes'] as const;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/** What the last cleaning did, in a sentence. */
function reportText(state: CharactersState, t: Texts): string {
  const { cleaned } = state;
  if (cleaned === undefined) return '';
  const { action, changed, count = 0 } = cleaned;
  const report = t.cleanup.report;
  switch (action.type) {
    case 'remove-invisible':
      return changed ? report['remove-invisible'](count) : report['remove-invisible-none'];
    case 'plain-spaces':
      return changed ? report['plain-spaces'](count) : report['plain-spaces-none'];
    case 'normalise':
      return changed ? report.normalise(action.form) : report['normalise-none'](action.form);
    case 'line-endings': {
      const ending = t.cleanup.endings[action.ending].split(' ')[0] ?? '';
      return changed ? report['line-endings'](count, ending) : report['line-endings-none'](ending);
    }
  }
}

interface MarkProps {
  readonly kind: CharacterKind;
  readonly mark: string;
  readonly codePoint: number;
  readonly title?: string;
}

/** A character that does not print, or a space, drawn as the mark that stands for it. */
function Mark({ kind, mark, codePoint, title }: MarkProps): React.JSX.Element {
  return (
    <span
      className={`chars-mark chars-mark-${toneOf(kind)}`}
      title={title ?? `${formatCodePoint(codePoint)} ${nameOf(codePoint) ?? ''}`.trim()}
    >
      {mark}
    </span>
  );
}

function VisibleText({
  segments,
}: {
  readonly segments: readonly VisibleSegment[];
}): React.JSX.Element {
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === 'text' ? (
          <span key={index}>{segment.text}</span>
        ) : (
          <Mark
            key={index}
            kind={segment.kind}
            mark={segment.mark}
            codePoint={segment.codePoint}
            {...(segment.kind === 'crlf' ? { title: 'U+000D U+000A' } : {})}
          />
        ),
      )}
    </>
  );
}

/** The character of a row as the page shows it: marks for the invisible, the letter for the rest. */
function Glyph({ row }: { readonly row: CharacterRow }): React.JSX.Element {
  if (row.kind === 'crlf') {
    return <Mark kind="crlf" mark="CRLF" codePoint={0x0d} title="U+000D U+000A" />;
  }
  return (
    <>
      {row.parts.map((part, index) =>
        part.kind === undefined ? (
          <span key={index} className="chars-glyph">
            {part.category.startsWith('M') ? `◌${part.character}` : part.character}
          </span>
        ) : (
          <Mark
            key={index}
            kind={part.kind}
            mark={markOf(part.codePoint)}
            codePoint={part.codePoint}
          />
        ),
      )}
    </>
  );
}

interface PagerProps {
  readonly label: string;
  readonly page: number;
  readonly pages: number;
  readonly summary: string;
  readonly t: Texts;
  readonly onPage: (page: number) => void;
}

function Pager({ label, page, pages, summary, t, onPage }: PagerProps): React.JSX.Element {
  return (
    <nav className="chars-pager" aria-label={`${label} · ${t.pager.nav}`}>
      <button
        type="button"
        className="btn btn-ghost btn-small"
        disabled={page <= 0}
        onClick={() => {
          onPage(page - 1);
        }}
      >
        <Icon name="chevron-left" size={16} />
        {t.pager.previous}
      </button>
      <span className="chars-pager-summary">{summary}</span>
      <button
        type="button"
        className="btn btn-ghost btn-small"
        disabled={page >= pages - 1}
        onClick={() => {
          onPage(page + 1);
        }}
      >
        {t.pager.next}
        <Icon name="chevron-right" size={16} />
      </button>
    </nav>
  );
}

/**
 * The character inspector: the text with its invisible characters made visible, a count by
 * kind, a table of every character, the lookalikes of a Latin text, and the cleanups that
 * follow. The text stays on the page.
 */
export function Characters({ session, clipboard }: CharactersProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | undefined>(undefined);
  const copiedTimer = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState<NormalForm>('NFC');
  const [ending, setEnding] = useState<LineEnding>('lf');
  const { mode, inspection, text } = state;
  const { lengths, kinds, confusables } = inspection;
  const numbers = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const number = (value: number): string => numbers.format(value);

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  // After a paste, the caret goes where the pasted text ends: React puts it at the very end.
  useLayoutEffect(() => {
    if (caret.current !== undefined) {
      area.current?.setSelectionRange(caret.current, caret.current);
      caret.current = undefined;
    }
  });

  const tablePages = Math.max(1, Math.ceil(lengths.graphemes / TABLE_PAGE));
  const visiblePages = Math.max(1, Math.ceil(lengths.utf16Units / VISIBLE_PAGE));
  const rows = useMemo(
    () => (mode === 'characters' ? inspection.rows(state.tablePage * TABLE_PAGE, TABLE_PAGE) : []),
    [mode, inspection, state.tablePage],
  );
  const segments = useMemo(
    () =>
      mode === 'whitespace'
        ? inspection.visible(
            state.visiblePage * VISIBLE_PAGE,
            (state.visiblePage + 1) * VISIBLE_PAGE,
          )
        : [],
    [mode, inspection, state.visiblePage],
  );

  function changeMode(next: CharacterMode): void {
    session.setMode(next);
    // The address names the view, never the text.
    replacePath(pathOf(next));
  }

  function announce(message: string): void {
    setStatus((previous) => nextStatus(previous, message));
  }

  function clean(action: CleanAction): void {
    void session.clean(action).then(() => {
      announce(reportText(session.getState(), t));
    });
  }

  function copy(): void {
    if (clipboard === undefined) return;
    clipboard.writeText(session.getState().text).then(
      () => {
        setCopied(true);
        announce(t.cleanup.copiedStatus);
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(false);
        }, COPIED_MS);
      },
      () => {
        announce(t.cleanup.copyFailed);
      },
    );
  }

  const empty = text === '';
  const first = state.tablePage * TABLE_PAGE;
  const visibleFrom = state.visiblePage * VISIBLE_PAGE;
  const total = lengths.utf16Units;
  const scriptName = (script: ScriptName): string => t.warnings.scripts[script];
  const scriptWith = (script: ScriptName): string => t.warnings.scriptsWith[script];

  return (
    <>
      <div className="chars">
        <ToolBand
          toolId={CHARACTERS_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="code"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="chars-work">
          <div className="chars-col">
            <section className="chars-card chars-input" aria-labelledby={`${id}-text-label`}>
              <div className="chars-card-head">
                <h2 id={`${id}-text-label`}>
                  <label htmlFor={`${id}-text`}>{t.text}</label>
                </h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    session.setText(t.exampleText);
                    area.current?.focus();
                  }}
                >
                  <Icon name="sparkle" size={16} />
                  {t.example}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  disabled={empty}
                  onClick={() => {
                    session.clear();
                    area.current?.focus();
                  }}
                >
                  <Icon name="eraser" size={16} />
                  {t.clear}
                </button>
              </div>
              <textarea
                id={`${id}-text`}
                ref={area}
                className="chars-field"
                rows={6}
                value={text}
                placeholder={t.textPlaceholder}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                aria-describedby={`${id}-note`}
                onChange={(event) => {
                  session.setText(editRaw(session.getState().text, event.target.value));
                }}
                onPaste={(event) => {
                  // A text box turns CR LF into LF: a paste with a CR goes in by hand.
                  const pasted = event.clipboardData.getData('text/plain');
                  if (!pasted.includes('\r')) return;
                  event.preventDefault();
                  const { selectionStart, selectionEnd } = event.currentTarget;
                  const result = insertRaw(
                    session.getState().text,
                    selectionStart,
                    selectionEnd,
                    pasted,
                  );
                  caret.current = result.caret;
                  session.setText(result.text);
                }}
                onSelect={(event) => {
                  const raw = session.getState().text;
                  session.setSelection(
                    toRawOffset(raw, event.currentTarget.selectionStart),
                    toRawOffset(raw, event.currentTarget.selectionEnd),
                  );
                }}
              />
              <p className="chars-hint" id={`${id}-note`}>
                {state.subject === 'selection'
                  ? t.selectionNote(number(lengths.graphemes))
                  : '\u00a0'}
              </p>
            </section>

            {state.failure !== undefined ? (
              <p className="chars-error" role="alert">
                <Icon name="alert" size={18} />
                {t.failed[state.failure]}
              </p>
            ) : state.busy ? (
              <p className="chars-busy" role="status">
                <progress aria-label={t.busy} />
                {t.busy}
              </p>
            ) : null}

            <section className="chars-card" aria-labelledby={`${id}-lengths`}>
              <h2 id={`${id}-lengths`} className="visually-hidden">
                {t.lengths.title}
              </h2>
              <dl className="chars-figures" aria-busy={state.busy}>
                {FIGURES.map((key) => (
                  <div key={key} title={t.lengths[`${key}Hint`]}>
                    <dt>{t.lengths[key]}</dt>
                    <dd>{number(lengths[key])}</dd>
                  </div>
                ))}
              </dl>
              {!empty && (
                <>
                  <h3 className="chars-sub">{t.kinds.title}</h3>
                  {kinds.length === 0 ? (
                    <p className="chars-hint">{t.kinds.none}</p>
                  ) : (
                    <ul className="chars-kinds" aria-label={t.kinds.title}>
                      {kinds.map(({ kind, count }) => (
                        <li key={kind}>
                          <span
                            className={`chars-mark chars-mark-${toneOf(kind)}`}
                            aria-hidden="true"
                          >
                            {KIND_BADGE[kind]}
                          </span>
                          <span>{t.kinds.names[kind]}</span>
                          <strong>{number(count)}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>

            {!empty && (
              <section className="chars-card" aria-labelledby={`${id}-warnings`}>
                <h2 id={`${id}-warnings`}>{t.warnings.title}</h2>
                {confusables.scripts.length > 0 && (
                  <p className="chars-hint">
                    {t.warnings.alphabets(
                      confusables.scripts
                        .map((share) => `${scriptName(share.script)} ${number(share.letters)}`)
                        .join(' · '),
                    )}
                  </p>
                )}
                {confusables.lookalikeCount === 0 && confusables.mixedWordCount === 0 ? (
                  <p className="chars-ok">
                    <Icon name="check" size={18} />
                    {t.warnings.none}
                  </p>
                ) : (
                  <div className="chars-warn">
                    {confusables.lookalikeCount > 0 && (
                      <>
                        <p className="chars-alert">
                          <Icon name="alert" size={18} />
                          {t.warnings.lookalikes(confusables.lookalikeCount)}
                        </p>
                        <ul>
                          {confusables.lookalikes.slice(0, LISTED).map((found) => (
                            <li key={found.offset}>
                              {t.warnings.lookalike(
                                found.character,
                                formatCodePoint(found.codePoint),
                                scriptWith(found.script),
                                found.looksLike,
                              )}
                            </li>
                          ))}
                        </ul>
                        {confusables.lookalikeCount > LISTED && (
                          <p className="chars-hint">
                            {t.warnings.more(LISTED, confusables.lookalikeCount)}
                          </p>
                        )}
                      </>
                    )}
                    {confusables.mixedWordCount > 0 && (
                      <>
                        <p className="chars-alert">
                          <Icon name="alert" size={18} />
                          {t.warnings.mixed(confusables.mixedWordCount)}
                        </p>
                        <ul>
                          {confusables.mixedWords.slice(0, LISTED).map((word) => (
                            <li key={word.offset}>
                              {t.warnings.mixedWord(
                                word.word,
                                word.scripts.map(scriptWith).join(t.warnings.and),
                              )}
                            </li>
                          ))}
                        </ul>
                        {confusables.mixedWordCount > LISTED && (
                          <p className="chars-hint">
                            {t.warnings.more(LISTED, confusables.mixedWordCount)}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </section>
            )}

            <section className="chars-card" aria-labelledby={`${id}-cleanup`}>
              <div className="chars-card-head">
                <h2 id={`${id}-cleanup`}>{t.cleanup.title}</h2>
                <span className="chars-hint">{t.cleanup.scope}</span>
              </div>
              <div className="chars-actions">
                <button
                  type="button"
                  className="btn btn-soft"
                  disabled={empty}
                  onClick={() => {
                    clean({ type: 'remove-invisible' });
                  }}
                >
                  <Icon name="eye-off" size={16} />
                  {t.cleanup.removeInvisible}
                </button>
                <button
                  type="button"
                  className="btn btn-soft"
                  disabled={empty}
                  onClick={() => {
                    clean({ type: 'plain-spaces' });
                  }}
                >
                  <Icon name="replace" size={16} />
                  {t.cleanup.plainSpaces}
                </button>
              </div>
              <div className="chars-actions">
                <div className="chars-select-group">
                  <label htmlFor={`${id}-form`}>{t.cleanup.normaliseForm}</label>
                  <span className="chars-select-box">
                    <select
                      id={`${id}-form`}
                      value={form}
                      onChange={(event) => {
                        setForm(event.target.value as NormalForm);
                      }}
                    >
                      {NORMAL_FORMS.map((option) => (
                        <option key={option} value={option}>
                          {t.cleanup.forms[option]}
                        </option>
                      ))}
                    </select>
                    <Icon name="chevron-down" size={16} />
                  </span>
                  <button
                    type="button"
                    className="btn btn-soft"
                    disabled={empty}
                    onClick={() => {
                      clean({ type: 'normalise', form });
                    }}
                  >
                    {t.cleanup.normalise}
                  </button>
                </div>
                <div className="chars-select-group">
                  <label htmlFor={`${id}-ending`}>{t.cleanup.lineEnding}</label>
                  <span className="chars-select-box">
                    <select
                      id={`${id}-ending`}
                      value={ending}
                      onChange={(event) => {
                        setEnding(event.target.value as LineEnding);
                      }}
                    >
                      {LINE_ENDINGS.map((option) => (
                        <option key={option} value={option}>
                          {t.cleanup.endings[option]}
                        </option>
                      ))}
                    </select>
                    <Icon name="chevron-down" size={16} />
                  </span>
                  <button
                    type="button"
                    className="btn btn-soft"
                    disabled={empty}
                    onClick={() => {
                      clean({ type: 'line-endings', ending });
                    }}
                  >
                    {t.cleanup.lineEndings}
                  </button>
                </div>
              </div>
              <div className="chars-actions chars-final">
                <p className="chars-report">{reportText(state, t)}</p>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  disabled={!state.canUndo}
                  onClick={() => {
                    session.undo();
                    announce(t.cleanup.undone);
                  }}
                >
                  <Icon name="undo" size={16} />
                  {t.cleanup.undo}
                </button>
                <button
                  type="button"
                  className="btn btn-accent"
                  disabled={empty || clipboard === undefined}
                  onClick={copy}
                >
                  <Icon name={copied ? 'check' : 'copy'} size={16} />
                  {copied ? t.cleanup.copied : t.cleanup.copy}
                </button>
              </div>
            </section>

            <fieldset className="chars-modes">
              <legend className="visually-hidden">{t.modes.legend}</legend>
              {CHARACTER_MODES.map((option) => (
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
                  <Icon name={option === 'whitespace' ? 'eye' : 'table'} size={18} />
                  {t.modes[option]}
                </label>
              ))}
            </fieldset>

            {mode === 'whitespace' ? (
              <section className="chars-card" aria-labelledby={`${id}-visible`}>
                <h2 id={`${id}-visible`}>{t.visible.title}</h2>
                <p className="chars-hint">{t.visible.legend}</p>
                {empty ? (
                  <p className="chars-hint">{t.visible.empty}</p>
                ) : (
                  <>
                    <pre className="chars-visible" aria-label={t.visible.region}>
                      <VisibleText segments={segments} />
                    </pre>
                    {visiblePages > 1 && (
                      <Pager
                        label={t.visible.title}
                        page={state.visiblePage}
                        pages={visiblePages}
                        summary={t.visible.page(
                          number(visibleFrom + 1),
                          number(Math.min(visibleFrom + VISIBLE_PAGE, total)),
                          number(total),
                        )}
                        t={t}
                        onPage={(page) => {
                          session.setVisiblePage(page);
                        }}
                      />
                    )}
                  </>
                )}
              </section>
            ) : (
              <section className="chars-card" aria-labelledby={`${id}-table`}>
                <h2 id={`${id}-table`}>{t.table.title}</h2>
                {empty ? (
                  <p className="chars-hint">{t.table.empty}</p>
                ) : (
                  <>
                    <table className="chars-table" aria-label={t.table.region}>
                      <thead>
                        <tr>
                          <th scope="col">{t.table.columns.character}</th>
                          <th scope="col">{t.table.columns.codePoints}</th>
                          <th scope="col">{t.table.columns.name}</th>
                          <th scope="col">{t.table.columns.category}</th>
                          <th scope="col">{t.table.columns.utf8}</th>
                          <th scope="col">{t.table.columns.utf16}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr
                            key={row.index}
                            className={row.lookalike === undefined ? undefined : 'is-warn'}
                          >
                            <td data-label={t.table.columns.character}>
                              <Glyph row={row} />
                            </td>
                            <td data-label={t.table.columns.codePoints}>
                              {row.parts.map((part, index) => (
                                <code key={index}>{part.hex}</code>
                              ))}
                            </td>
                            <td data-label={t.table.columns.name}>
                              {row.parts.map((part, index) => (
                                <span
                                  key={index}
                                  className={part.name === undefined ? 'is-muted' : undefined}
                                >
                                  {part.name ?? t.table.noName}
                                </span>
                              ))}
                              {row.lookalike !== undefined && (
                                <strong className="chars-lookalike">
                                  <Icon name="alert" size={14} />
                                  {t.table.lookalike(row.lookalike.looksLike)}
                                </strong>
                              )}
                            </td>
                            <td data-label={t.table.columns.category}>
                              {row.parts.map((part, index) => (
                                <span key={index}>
                                  {part.category}
                                  <small>{` · ${categoryName(t, part.category)}`}</small>
                                </span>
                              ))}
                            </td>
                            <td data-label={t.table.columns.utf8}>
                              <code>{hexBytes(row.utf8)}</code>
                            </td>
                            <td data-label={t.table.columns.utf16}>
                              <code>{hexUnits(row.utf16)}</code>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {tablePages > 1 && (
                      <Pager
                        label={t.table.title}
                        page={state.tablePage}
                        pages={tablePages}
                        summary={t.table.page(
                          number(first + 1),
                          number(Math.min(first + TABLE_PAGE, lengths.graphemes)),
                          number(lengths.graphemes),
                        )}
                        t={t}
                        onPage={(page) => {
                          session.setTablePage(page);
                        }}
                      />
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        </div>
      </div>
      <div className="chars-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

/** The plain name of a general category, "Cn" (not assigned) when none is listed. */
function categoryName(t: Texts, code: string): string {
  const names: Readonly<Record<string, string>> = t.table.categories;
  return names[code] ?? names['Cn'] ?? code;
}
