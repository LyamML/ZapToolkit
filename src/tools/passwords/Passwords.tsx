import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { replacePath } from '../../app/router/router';
import { useNarrow } from '../../ui/useNarrow';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { BatchList } from './BatchList';
import { PASSWORDS_ID } from './definition';
import { PassphraseSettings } from './PassphraseSettings';
import { PasswordSettings } from './PasswordSettings';
import type { PasswordsMode, PasswordsSession } from './PasswordsSession';
import { PinSettings } from './PinSettings';
import { presetFor } from './presets';
import { CopyFallback, MainActions, ResultCard } from './ResultCard';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardWriter {
  writeText(text: string): Promise<void>;
}

export interface PasswordsProps {
  readonly alias: ToolAlias;
  readonly session: PasswordsSession;
  readonly clipboard: ClipboardWriter | undefined;
}

const MODES: readonly PasswordsMode[] = ['password', 'passphrase', 'pin'];

/** How long "Copied" stays on a button (spec § 2.1). */
const COPIED_MS = 2000;

/**
 * A message for the live region. The same text twice is not read again by screen readers:
 * a repeated message gets a no-break space at its end, or loses it, so each one is read.
 */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/** Whether a modal window covers the page: its shortcuts are not the tool's then. */
function modalOpen(): boolean {
  return document.querySelector('dialog[open], [aria-modal="true"]') !== null;
}

/**
 * The password tool: a password, a passphrase or a PIN drawn at random (spec § 2), one
 * page for three addresses (D-025). Nothing is kept once the page closes.
 */
export function Passwords({ alias, session, clipboard }: PasswordsProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const narrow = useNarrow();
  const modeName = useId();
  const [status, setStatus] = useState('');
  /** Which button says "Copied": the main value, a number of the list, or 0 for all. */
  const [copied, setCopied] = useState<'main' | number | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const newButton = useRef<HTMLButtonElement>(null);
  const fallbackBox = useRef<HTMLDivElement>(null);
  /** Set when a draw removes the copy field that had the focus: New takes it (no lost focus). */
  const refocusNew = useRef(false);
  const announcedDraw = useRef(state.draw);
  const { mode, result } = state;
  const separator = state.passphrase.separator;
  const values = result.status === 'ready' ? result.values : [];

  // Another address of the tool (search, link, Back) opens its mode on the same page.
  const aliasMode = presetFor(alias.preset);
  useEffect(() => {
    session.setMode(aliasMode);
  }, [session, aliasMode]);

  // The words follow the site's language until the user picks theirs (A8).
  useEffect(() => {
    session.followSiteLanguage(locale);
  }, [session, locale]);

  // Each new draw is announced, without the value (spec § 3); the old messages go.
  useEffect(() => {
    if (state.draw === announcedDraw.current || result.status !== 'ready') {
      return;
    }
    announcedDraw.current = state.draw;
    const strength =
      mode === 'pin'
        ? ''
        : `${t.levels[result.level]}, ${t.bits(Math.floor(result.bits).toLocaleString(locale))}`;
    const message = t.announce(mode, result.values.length, strength);
    setStatus((previous) => nextStatus(previous, message));
    setCopied(null);
    setFallback(null);
  }, [state.draw, result, mode, t, locale]);

  useEffect(() => {
    if (refocusNew.current && fallback === null) {
      refocusNew.current = false;
      newButton.current?.focus();
    }
  });

  /** Draws again; if the copy field had the focus, it goes to New once the field is gone. */
  function drawAgain(): void {
    refocusNew.current = fallbackBox.current?.contains(document.activeElement) ?? false;
    session.regenerate();
  }

  // Ctrl Enter draws again from anywhere on the page (A7); no single key, to keep typing.
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !modalOpen()) {
        event.preventDefault();
        refocusNew.current = fallbackBox.current?.contains(document.activeElement) ?? false;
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

  function changeMode(next: PasswordsMode): void {
    session.setMode(next);
    // The address names the mode, never the value nor the settings (A6, STRIDE).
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

  const actions = {
    onNew: drawAgain,
    onCopy: () => {
      const first = values[0];
      if (first !== undefined) copy(first, 'main', t.copiedStatus);
    },
    onRetry: () => {
      session.regenerate();
    },
    onToggleMask: () => {
      session.toggleMask();
    },
  };

  return (
    <>
      <div className="pw">
        <ToolBand
          toolId={PASSWORDS_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="password"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="pw-work">
          <div className="pw-col">
            <fieldset className="pw-modes">
              <legend className="visually-hidden">{t.mode.legend}</legend>
              {MODES.map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name={modeName}
                    value={option}
                    checked={mode === option}
                    onChange={() => {
                      changeMode(option);
                    }}
                  />
                  <span className="pw-mode-long">{t.mode[option]}</span>
                  <span className="pw-mode-short" aria-hidden="true">
                    {t.modeShort[option]}
                  </span>
                </label>
              ))}
            </fieldset>

            <ResultCard
              mode={mode}
              result={result}
              separator={separator}
              masked={state.masked}
              copied={copied === 'main'}
              withActions={!narrow}
              newRef={newButton}
              {...actions}
            />
            {fallback !== null && (
              <CopyFallback text={fallback} masked={state.masked} ref={fallbackBox} />
            )}

            {mode === 'password' && (
              <PasswordSettings
                options={state.password}
                count={state.count}
                issues={result.status === 'invalid' ? result.issues : []}
                onChange={(change) => {
                  session.updatePassword(change);
                }}
                onCount={(count) => {
                  session.setCount(count);
                }}
              />
            )}
            {mode === 'passphrase' && (
              <PassphraseSettings
                settings={state.passphrase}
                count={state.count}
                onChange={(change) => {
                  session.updatePassphrase(change);
                }}
                onLanguage={(language) => {
                  session.chooseLanguage(language);
                }}
                onCount={(count) => {
                  session.setCount(count);
                }}
              />
            )}
            {mode === 'pin' && (
              <PinSettings
                options={state.pin}
                count={state.count}
                onChange={(change) => {
                  session.updatePin(change);
                }}
                onCount={(count) => {
                  session.setCount(count);
                }}
              />
            )}

            {values.length > 1 && (
              <BatchList
                values={values}
                mode={mode}
                separator={separator}
                masked={state.masked}
                copied={typeof copied === 'number' ? copied : null}
                onCopy={(number) => {
                  const value = values[number - 1];
                  if (value !== undefined) copy(value, number, t.copiedNth(number));
                }}
                onCopyAll={() => {
                  copy(values.join('\n'), 0, t.allCopied);
                }}
              />
            )}
          </div>
        </div>
        {narrow && (
          <div className="pw-bottom">
            <MainActions
              canCopy={values.length > 0}
              copied={copied === 'main'}
              onNew={actions.onNew}
              newRef={newButton}
              onCopy={actions.onCopy}
            />
          </div>
        )}
      </div>
      <div className="pw-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}
