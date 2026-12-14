import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { replacePath } from '../../app/router/router';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useNarrow } from '../../ui/useNarrow';
import { useStore } from '../../ui/store';
import { kindOf, pathOf } from './aliases';
import { UNIQUE_IDS_ID } from './definition';
import { formatBits, formatCount, formatTime } from './format';
import { Settings } from './Settings';
import { texts } from './texts';
import { ID_KINDS, type IdKind, type UniqueIdsSession } from './UniqueIdsSession';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardWriter {
  writeText(text: string): Promise<void>;
}

export interface UniqueIdsProps {
  readonly alias: ToolAlias;
  readonly session: UniqueIdsSession;
  readonly clipboard: ClipboardWriter | undefined;
  /** Saves the IDs as a file; the browser download by default. */
  readonly save?: (bytes: Uint8Array, name: string, type: string) => void;
}

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/** Whether a modal window covers the page: its shortcuts are not the tool's then. */
function modalOpen(): boolean {
  return document.querySelector('dialog[open], [aria-modal="true"]') !== null;
}

/**
 * The unique ID tool: UUID v4 and v7, ULID and Nano ID, one or a thousand, drawn in the
 * browser. One page for four addresses (D-025); nothing is kept once the page closes.
 */
export function UniqueIds({
  alias,
  session,
  clipboard,
  save = saveFile,
}: UniqueIdsProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const narrow = useNarrow();
  const kindName = useId();
  const [status, setStatus] = useState('');
  /** Which button says "Copied": the main value, a number of the list, or 0 for all. */
  const [copied, setCopied] = useState<'main' | number | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const announcedDraw = useRef(state.draw);
  const { kind, result } = state;
  const values = result.status === 'ready' ? result.values : [];
  const first = values[0];

  // Another address of the tool (search, link, Back) opens its kind on the same page.
  const aliasKind = kindOf(alias.preset);
  useEffect(() => {
    session.setKind(aliasKind);
  }, [session, aliasKind]);

  // Each new draw is announced, without the IDs; the old messages go.
  useEffect(() => {
    if (state.draw === announcedDraw.current || result.status !== 'ready') {
      return;
    }
    announcedDraw.current = state.draw;
    setStatus((previous) => nextStatus(previous, t.announce(result.values.length)));
    setCopied(null);
    setFallback(null);
  }, [state.draw, result, t]);

  // Ctrl Enter draws again from anywhere on the page; no single key, to keep typing.
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !modalOpen()) {
        event.preventDefault();
        session.regenerate();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [session]);

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function changeKind(next: IdKind): void {
    session.setKind(next);
    // The address names the kind, never the IDs nor the settings.
    replacePath(pathOf(next));
  }

  function copy(text: string, which: 'main' | number, announcement: string): void {
    const done = (): void => {
      setFallback(null);
      setCopied(which);
      setStatus((previous) => nextStatus(previous, announcement));
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => {
        setCopied(null);
      }, COPIED_MS);
    };
    if (clipboard === undefined) {
      setFallback(text);
      return;
    }
    clipboard.writeText(text).then(done, () => {
      setFallback(text);
    });
  }

  function copyMain(): void {
    if (first !== undefined) copy(first, 'main', t.copiedStatus);
  }

  const mainActions = (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        aria-keyshortcuts="Control+Enter"
        onClick={() => {
          session.regenerate();
        }}
      >
        <Icon name="refresh" size={18} />
        {t.newOne}
      </button>
      <button
        type="button"
        className="btn btn-accent"
        disabled={first === undefined}
        onClick={copyMain}
      >
        <Icon name={copied === 'main' ? 'check' : 'copy'} size={18} />
        {copied === 'main' ? t.copied : t.copy}
      </button>
    </>
  );

  let value: React.JSX.Element;
  if (result.status === 'ready' && first !== undefined) {
    value = (
      // `output` is a live region by default: the ID is never read aloud on its own.
      <output className={`uid-value uid-value-${kind}`} aria-label={t.value} aria-live="off">
        {first}
      </output>
    );
  } else if (result.status === 'error') {
    value = (
      <p className="uid-value uid-value-error" role="alert">
        {t.errors[result.error]}
      </p>
    );
  } else {
    value = (
      <p className="uid-value uid-value-wait" aria-hidden="true">
        —
      </p>
    );
  }

  const perMs = kind === 'uuid-v7' || kind === 'ulid';

  return (
    <>
      <div className="uid">
        <ToolBand
          toolId={UNIQUE_IDS_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="hash"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="uid-work">
          <div className="uid-col">
            <fieldset className="uid-kinds" aria-describedby={`${kindName}-note`}>
              <legend className="visually-hidden">{t.kind.legend}</legend>
              {ID_KINDS.map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name={kindName}
                    value={option}
                    checked={kind === option}
                    onChange={() => {
                      changeKind(option);
                    }}
                  />
                  <span className="uid-kind-long">{t.kind[option]}</span>
                  <span className="uid-kind-short" aria-hidden="true">
                    {t.kindShort[option]}
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="uid-kind-note" id={`${kindName}-note`}>
              {t.kindNote[kind]}
            </p>

            <div className="uid-card uid-result">
              <div className="uid-result-top">
                {value}
                {!narrow && <div className="uid-result-actions">{mainActions}</div>}
              </div>
              {result.status === 'ready' && (
                <div className="uid-facts">
                  <p>
                    <strong>{t.bits(formatBits(result.bits, locale))}</strong>
                    <span>{t.safeCount(formatCount(result.safeCount, locale), perMs)}</span>
                  </p>
                  {result.time !== undefined && (
                    <p className="uid-time">
                      <Icon name="clock" size={16} />
                      {t.timeInside(formatTime(result.time, locale))}
                    </p>
                  )}
                </div>
              )}
            </div>
            {fallback !== null && <CopyFallback text={fallback} />}

            <Settings
              kind={kind}
              uuid={state.uuid}
              ulid={state.ulid}
              nanoid={state.nanoid}
              count={state.count}
              alphabetTooSmall={result.status === 'invalid'}
              onUuid={(change) => {
                session.updateUuid(change);
              }}
              onUlid={(change) => {
                session.updateUlid(change);
              }}
              onNanoId={(change) => {
                session.updateNanoId(change);
              }}
              onCount={(count) => {
                session.setCount(count);
              }}
            />

            {values.length > 1 && (
              <section className="uid-card uid-batch" aria-labelledby="uid-batch-title">
                <div className="uid-batch-head">
                  <h2 id="uid-batch-title">{t.listTitle(values.length - 1)}</h2>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      save(
                        new TextEncoder().encode(`${values.join('\n')}\n`),
                        t.fileName,
                        'text/plain',
                      );
                    }}
                  >
                    <Icon name="download" size={17} />
                    {t.save}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      copy(values.join('\n'), 0, t.allCopied);
                    }}
                  >
                    <Icon name={copied === 0 ? 'check' : 'copy'} size={17} />
                    {copied === 0 ? t.copied : t.copyAll(values.length)}
                  </button>
                </div>
                <ol className="uid-batch-list" start={2}>
                  {values.slice(1).map((id, index) => {
                    const number = index + 2;
                    return (
                      <li key={index}>
                        <span className="uid-batch-number" aria-hidden="true">
                          {number}
                        </span>
                        <code className="uid-batch-value">{id}</code>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={t.copyNth(number)}
                          onClick={() => {
                            copy(id, number, t.copiedNth(number));
                          }}
                        >
                          <Icon name={copied === number ? 'check' : 'copy'} size={18} />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
          </div>
        </div>
        {narrow && <div className="uid-bottom">{mainActions}</div>}
      </div>
      <div className="uid-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}

/** When the clipboard refuses: the text, selected, to copy by hand. */
function CopyFallback({ text }: { readonly text: string }): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [text]);
  return (
    <div className="uid-copy-fallback">
      <p role="alert">{t.copyFailed}</p>
      <textarea
        ref={field}
        className="uid-input uid-fallback-field"
        readOnly
        rows={Math.min(6, text.split('\n').length)}
        value={text}
        aria-label={t.copyField}
      />
    </div>
  );
}
