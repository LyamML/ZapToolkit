import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import {
  STATUS_CLASSES,
  classOf,
  statusLine,
  type HttpStatus,
} from '../../engines/http-status/HttpStatus';
import { HTTP_STATUSES } from '../../engines/http-status/httpStatuses';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOfCode } from './aliases';
import { HTTP_STATUS_ID } from './definition';
import type { HttpStatusSession } from './HttpStatusSession';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface HttpStatusReferenceProps {
  readonly session: HttpStatusSession;
  readonly clipboard: ClipboardAccess | undefined;
}

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/**
 * The HTTP status reference: search a code by number, name or words, filter by class, read
 * what it means and which of its neighbours to use instead, copy it. Each code has an address.
 */
export function HttpStatusReference({
  session,
  clipboard,
}: HttpStatusReferenceProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<number | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusDetail = useRef(false);
  const { query, cls, selected, results } = state;
  const open = selected === undefined ? undefined : HTTP_STATUSES.get(selected);

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  // After a choice made here, the reader lands on what it opened; an address does not move focus.
  useEffect(() => {
    if (focusDetail.current && selected !== undefined) {
      focusDetail.current = false;
      heading.current?.focus();
    }
  }, [selected, open]);

  function choose(code: number | undefined): void {
    focusDetail.current = code !== undefined;
    session.select(code);
    // The address names the open code, never what is typed.
    replacePath(pathOfCode(code));
  }

  function copy(item: HttpStatus): void {
    const line = statusLine(item);
    const done = (): void => {
      setFallback(null);
      setCopied(item.code);
      setStatus((previous) => nextStatus(previous, t.copiedStatus(line)));
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => {
        setCopied(null);
      }, COPIED_MS);
    };
    if (clipboard === undefined) {
      setFallback(line);
      return;
    }
    clipboard.writeText(line).then(done, () => {
      setFallback(line);
    });
  }

  return (
    <>
      <div className="hstatus">
        <ToolBand
          toolId={HTTP_STATUS_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="code"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="hstatus-work">
          <div className="hstatus-toolbar">
            <div className="hstatus-search">
              <label htmlFor={`${id}-search`}>{t.search}</label>
              <span className="hstatus-search-box">
                <Icon name="search" size={18} />
                <input
                  id={`${id}-search`}
                  type="search"
                  value={query}
                  placeholder={t.searchPlaceholder}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  onChange={(event) => {
                    session.setQuery(event.target.value);
                  }}
                />
              </span>
            </div>
            <div className="hstatus-classes" role="group" aria-label={t.classes.legend}>
              <button
                type="button"
                aria-pressed={cls === undefined}
                onClick={() => {
                  session.setClass(undefined);
                }}
              >
                {t.classes.all}
              </button>
              {STATUS_CLASSES.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={cls === option}
                  title={t.classes[option]}
                  onClick={() => {
                    session.setClass(cls === option ? undefined : option);
                  }}
                >
                  {`${String(option)}xx`}
                  <span className="hstatus-class-name">{t.classes[option]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="hstatus-cols">
            {selected !== undefined && (
              <section className="hstatus-detail" aria-labelledby={`${id}-title`}>
                {open === undefined ? (
                  <>
                    <div className="hstatus-detail-head">
                      <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
                        {t.detail}
                      </h2>
                      <CloseButton
                        label={t.close}
                        onClose={() => {
                          choose(undefined);
                        }}
                      />
                    </div>
                    <p className="hstatus-unknown">{t.unknown(selected)}</p>
                  </>
                ) : (
                  <>
                    <div className="hstatus-detail-head">
                      <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>
                        <span className={`hstatus-code is-${String(classOf(open.code))}`}>
                          {open.code}
                        </span>
                        {open.phrase}
                      </h2>
                      <CloseButton
                        label={t.close}
                        onClose={() => {
                          choose(undefined);
                        }}
                      />
                    </div>
                    <p className="hstatus-badges">
                      <span className="hstatus-badge">{t.classes[classOf(open.code)]}</span>
                      <span className={`hstatus-badge is-${open.kind}`}>
                        {open.origin === undefined
                          ? t.kinds[open.kind]
                          : t.unofficialBy(open.origin)}
                      </span>
                    </p>
                    <button
                      type="button"
                      className="btn btn-ink btn-small hstatus-copy"
                      onClick={() => {
                        copy(open);
                      }}
                    >
                      <Icon name={copied === open.code ? 'check' : 'copy'} size={16} />
                      {copied === open.code ? t.copied : t.copy}
                    </button>
                    {fallback !== null && <CopyFallback text={fallback} />}
                    <h3>{t.meaning}</h3>
                    <p>{open.summary[locale]}</p>
                    <h3>{t.whenToUse}</h3>
                    <p>{open.whenToUse[locale]}</p>
                    <h3>{t.facts}</h3>
                    <dl className="hstatus-facts">
                      <div>
                        <dt>{t.cacheable}</dt>
                        <dd title={t.cacheableHint}>{open.cacheable ? t.yes : t.no}</dd>
                      </div>
                      <div>
                        <dt>{t.definedIn}</dt>
                        <dd>{open.rfc ?? t.notInRegistry}</dd>
                      </div>
                    </dl>
                    {open.related.length > 0 && (
                      <>
                        <h3>{t.related}</h3>
                        <ul className="hstatus-related">
                          {open.related.map((code) => {
                            const other = HTTP_STATUSES.get(code);
                            return (
                              other !== undefined && (
                                <li key={code}>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-small"
                                    onClick={() => {
                                      choose(code);
                                    }}
                                  >
                                    {statusLine(other)}
                                  </button>
                                </li>
                              )
                            );
                          })}
                        </ul>
                      </>
                    )}
                  </>
                )}
              </section>
            )}

            <section className="hstatus-list" aria-label={t.toolName}>
              <p className="hstatus-count" role="status">
                {t.count(results.length)}
              </p>
              {results.length === 0 ? (
                <p className="hstatus-empty">{t.nothing}</p>
              ) : (
                <ul>
                  {results.map((item) => (
                    <li key={item.code} className={item.code === selected ? 'is-open' : undefined}>
                      <button
                        type="button"
                        className="hstatus-row"
                        aria-current={item.code === selected ? 'true' : undefined}
                        onClick={() => {
                          choose(item.code);
                        }}
                      >
                        <span className={`hstatus-code is-${String(classOf(item.code))}`}>
                          {item.code}
                        </span>
                        <span className="hstatus-row-text">
                          <strong>{item.phrase}</strong>
                          {item.kind !== 'standard' && (
                            <span className={`hstatus-badge is-${item.kind}`}>
                              {t.kinds[item.kind]}
                            </span>
                          )}
                          <small>{item.summary[locale]}</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small hstatus-row-copy"
                        aria-label={t.copyLine(statusLine(item))}
                        onClick={() => {
                          copy(item);
                        }}
                      >
                        <Icon name={copied === item.code ? 'check' : 'copy'} size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
      <div className="hstatus-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

function CloseButton({
  label,
  onClose,
}: {
  readonly label: string;
  readonly onClose: () => void;
}): React.JSX.Element {
  return (
    <button type="button" className="btn btn-ghost btn-small" aria-label={label} onClick={onClose}>
      <Icon name="close" size={16} />
    </button>
  );
}

/** When the clipboard refuses: the text, selected, to copy by hand. */
function CopyFallback({ text }: { readonly text: string }): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [text]);
  return (
    <div className="hstatus-fallback">
      <p role="alert">{t.copyFailed}</p>
      <input ref={field} readOnly value={text} aria-label={t.copyField} />
    </div>
  );
}
