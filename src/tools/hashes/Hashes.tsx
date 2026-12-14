import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import { ALGORITHM_INFO, HASH_ALGORITHMS, type HashAlgorithm } from '../../engines/hash/Hashes';
import {
  HASH_FORMATS,
  candidatesOf,
  formatHash,
  matchOf,
  readExpected,
  sriOf,
  type HashFormat,
} from '../../engines/hash/HashFormat';
import { DropZone } from '../../ui/DropZone';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { HASHES_ID } from './definition';
import { byteSize, percent } from './format';
import { HASH_MODES, type HashMode, type HashesSession, type HashesState } from './HashesSession';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface HashesProps {
  readonly session: HashesSession;
  readonly clipboard: ClipboardAccess | undefined;
}

type Texts = (typeof texts)['en'];

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

function nameOf(algorithm: HashAlgorithm, hmac: boolean): string {
  const label = ALGORITHM_INFO[algorithm].label;
  return hmac ? `HMAC-${label}` : label;
}

interface Comparison {
  readonly tone: 'ok' | 'bad' | 'warn';
  readonly text: string;
  readonly match: HashAlgorithm | undefined;
}

function compare(state: HashesState, t: Texts): Comparison | undefined {
  const { work, expected } = state;
  if (expected.trim() === '' || work.status !== 'done') return undefined;
  const reading = readExpected(expected);
  if (reading === undefined) return { tone: 'warn', text: t.compare.unreadable, match: undefined };
  const match = matchOf(reading, work.results);
  if (match !== undefined) {
    return { tone: 'ok', text: t.compare.match(nameOf(match, work.hmac)), match };
  }
  const sized = candidatesOf(reading).filter((algorithm) => work.results[algorithm]);
  return {
    tone: 'bad',
    text:
      sized.length === 0
        ? t.compare.none
        : t.compare.sized(sized.map((algorithm) => nameOf(algorithm, work.hmac)).join(', ')),
    match: undefined,
  };
}

/**
 * The hashes tool: every hash of a text as it is typed, or of a file read in pieces, with an
 * optional HMAC key and a check against the hash a site gives. Nothing leaves the page.
 */
export function Hashes({ session, clipboard }: HashesProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { mode, work, format } = state;

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function changeMode(next: HashMode): void {
    session.setMode(next);
    // The address names the mode, never the text, the file or the key.
    replacePath(pathOf(next));
  }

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

  const comparison = compare(state, t);
  const hmac = work.status === 'done' && work.hmac;
  const shown = HASH_ALGORITHMS.filter(
    (algorithm) => work.status !== 'done' || work.results[algorithm] !== undefined,
  );
  const canClear =
    mode === 'file'
      ? state.file !== undefined
      : state.text !== '' || state.key !== '' || state.expected !== '';

  return (
    <>
      <div className="hashes">
        <ToolBand
          toolId={HASHES_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="code"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="hashes-work">
          <div className="hashes-col">
            <fieldset className="hashes-modes">
              <legend className="visually-hidden">{t.modes.legend}</legend>
              {HASH_MODES.map((option) => (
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
                  <Icon name={option === 'text' ? 'type' : 'file'} size={18} />
                  {t.modes[option]}
                </label>
              ))}
            </fieldset>

            <section className="hashes-card hashes-input" aria-label={t.modes[mode]}>
              {mode === 'text' ? (
                <>
                  <div className="hashes-card-head">
                    <h2>
                      <label htmlFor={`${id}-text`}>{t.text}</label>
                    </h2>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      disabled={!canClear}
                      onClick={() => {
                        session.clear();
                        document.getElementById(`${id}-text`)?.focus();
                      }}
                    >
                      <Icon name="eraser" size={16} />
                      {t.clear}
                    </button>
                  </div>
                  <textarea
                    id={`${id}-text`}
                    className="hashes-field"
                    rows={4}
                    value={state.text}
                    placeholder={t.textPlaceholder}
                    spellCheck={false}
                    autoComplete="off"
                    aria-describedby={`${id}-bytes`}
                    onChange={(event) => {
                      session.setText(event.target.value);
                    }}
                  />
                  <p className="hashes-hint" id={`${id}-bytes`}>
                    {t.textBytes(byteSize(new TextEncoder().encode(state.text).length, locale))}
                  </p>
                </>
              ) : state.file === undefined ? (
                <DropZone
                  accept=""
                  multiple={false}
                  buttonLabel={t.chooseFile}
                  onFiles={(files) => {
                    const file = files[0];
                    if (file !== undefined) session.setFile(file);
                  }}
                >
                  <Icon name="file-plus" size={28} />
                  <strong>{t.dropText}</strong>
                  <span>{t.dropHint}</span>
                </DropZone>
              ) : (
                <div className="hashes-file">
                  <Icon name="file" size={24} />
                  <p>
                    <strong>{state.file.name}</strong>
                    <span>{byteSize(state.file.size, locale)}</span>
                  </p>
                  <DropZone
                    accept=""
                    multiple={false}
                    buttonLabel={t.otherFile}
                    onFiles={(files) => {
                      const file = files[0];
                      if (file !== undefined) session.setFile(file);
                    }}
                  >
                    {null}
                  </DropZone>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      session.clear();
                    }}
                  >
                    <Icon name="eraser" size={16} />
                    {t.clear}
                  </button>
                </div>
              )}

              <div className="hashes-key">
                <label htmlFor={`${id}-key`}>{t.key}</label>
                <input
                  id={`${id}-key`}
                  className="hashes-field"
                  type="text"
                  value={state.key}
                  placeholder={t.keyPlaceholder}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  aria-describedby={`${id}-key-hint`}
                  onChange={(event) => {
                    session.setKey(event.target.value);
                  }}
                />
                <p className="hashes-hint" id={`${id}-key-hint`}>
                  {t.keyHint}
                </p>
              </div>
            </section>

            {work.status === 'failed' ? (
              <p className="hashes-error" role="alert">
                <Icon name="alert" size={18} />
                {t.failed[work.reason]}
              </p>
            ) : work.status === 'hashing' ? (
              <div className="hashes-progress">
                <progress max={1} value={work.progress} aria-labelledby={`${id}-progress`} />
                <span id={`${id}-progress`}>{t.reading(percent(work.progress, locale))}</span>
              </div>
            ) : (
              work.status === 'done' && (
                <section className="hashes-card" aria-labelledby={`${id}-results`}>
                  <div className="hashes-card-head">
                    <h2 id={`${id}-results`}>{t.results}</h2>
                    <div className="hashes-select">
                      <label htmlFor={`${id}-format`}>{t.format}</label>
                      <span className="hashes-select-box">
                        <select
                          id={`${id}-format`}
                          value={format}
                          onChange={(event) => {
                            session.setFormat(event.target.value as HashFormat);
                          }}
                        >
                          {HASH_FORMATS.map((option) => (
                            <option key={option} value={option}>
                              {t.formats[option]}
                            </option>
                          ))}
                        </select>
                        <Icon name="chevron-down" size={16} />
                      </span>
                    </div>
                  </div>
                  <ul className="hashes-list">
                    {shown.map((algorithm) => {
                      const bytes = work.results[algorithm];
                      if (bytes === undefined) return null;
                      const info = ALGORITHM_INFO[algorithm];
                      const name = nameOf(algorithm, hmac);
                      const value = formatHash(bytes, format);
                      const sri = hmac ? undefined : sriOf(algorithm, bytes);
                      const matched = comparison?.match === algorithm;
                      return (
                        <li key={algorithm} className={matched ? 'is-match' : undefined}>
                          <div className="hashes-row-head">
                            <strong>{name}</strong>
                            <small>{t.bits(info.bits)}</small>
                            {!info.secure && (
                              <span className="hashes-weak" title={t.weakHint}>
                                {t.weak}
                              </span>
                            )}
                            {matched && <Icon name="check" size={16} />}
                            <span className="hashes-row-actions">
                              {sri !== undefined && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-small"
                                  aria-label={`${copied === `${algorithm}-sri` ? t.copied : t.copy} · SRI ${name}`}
                                  onClick={() => {
                                    copy(sri, `${algorithm}-sri`, `SRI ${name}`);
                                  }}
                                >
                                  <Icon
                                    name={copied === `${algorithm}-sri` ? 'check' : 'copy'}
                                    size={16}
                                  />
                                  {t.copySri}
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-ghost btn-small"
                                aria-label={`${copied === algorithm ? t.copied : t.copy} · ${name}`}
                                onClick={() => {
                                  copy(value, algorithm, name);
                                }}
                              >
                                <Icon name={copied === algorithm ? 'check' : 'copy'} size={16} />
                                {copied === algorithm ? t.copied : t.copy}
                              </button>
                            </span>
                          </div>
                          <code className="hashes-value" aria-label={name}>
                            {value}
                          </code>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="hashes-compare">
                    <label htmlFor={`${id}-expected`}>{t.expected}</label>
                    <input
                      id={`${id}-expected`}
                      className="hashes-field"
                      type="text"
                      value={state.expected}
                      placeholder={t.expectedPlaceholder}
                      spellCheck={false}
                      autoComplete="off"
                      autoCapitalize="off"
                      onChange={(event) => {
                        session.setExpected(event.target.value);
                      }}
                    />
                    <p className={`hashes-verdict is-${comparison?.tone ?? 'idle'}`} role="status">
                      {comparison !== undefined && (
                        <>
                          <Icon
                            name={
                              comparison.tone === 'ok'
                                ? 'check'
                                : comparison.tone === 'bad'
                                  ? 'close'
                                  : 'alert'
                            }
                            size={18}
                          />
                          {comparison.text}
                        </>
                      )}
                    </p>
                  </div>
                </section>
              )
            )}
          </div>
        </div>
      </div>
      <div className="hashes-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}
