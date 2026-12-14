import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { CASE_CONVERTER_ID } from './definition';
import { CASE_STYLES, type CasePreset, type CaseStyle } from './CaseConverterSession';
import type { CaseConverterSession } from './CaseConverterSession';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface CaseConverterProps {
  /** The case the address of the page asks for. */
  readonly preset: CasePreset;
  readonly session: CaseConverterSession;
  readonly clipboard: ClipboardAccess | undefined;
}

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/**
 * The case converter: a text written at once in camelCase, snake_case, UPPERCASE and the other
 * cases, each with its copy button. Nothing leaves the page, nothing is kept.
 */
export function CaseConverter({
  preset,
  session,
  clipboard,
}: CaseConverterProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<CaseStyle | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { text, highlight, lineByLine, stripAccents } = state;
  const results = session.results(locale);

  // Another address of the tool (search, link, Back) puts its case in the light on the same page.
  useEffect(() => {
    session.setHighlight(preset);
  }, [session, preset]);

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function copy(style: CaseStyle): void {
    if (clipboard === undefined) return;
    clipboard.writeText(results[style]).then(
      () => {
        setCopied(style);
        setStatus((previous) => nextStatus(previous, t.copiedStatus(t.cases[style])));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(null);
        }, COPIED_MS);
      },
      () => undefined,
    );
  }

  function choose(style: CaseStyle): void {
    session.setHighlight(style);
    // The address names the case, never the text.
    replacePath(pathOf(style));
  }

  return (
    <>
      <div className="case">
        <ToolBand
          toolId={CASE_CONVERTER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="letters"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="case-work">
          <div className="case-col">
            <section className="case-card case-input" aria-label={t.text}>
              <div className="case-card-head">
                <h2>
                  <label htmlFor={`${id}-text`}>{t.text}</label>
                </h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  disabled={text === ''}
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
                className="case-field"
                rows={4}
                value={text}
                placeholder={t.textPlaceholder}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                onChange={(event) => {
                  session.setText(event.target.value);
                }}
              />
              <div className="case-options">
                <label className="case-option">
                  <input
                    type="checkbox"
                    checked={lineByLine}
                    aria-describedby={`${id}-lines`}
                    onChange={(event) => {
                      session.setLineByLine(event.target.checked);
                    }}
                  />
                  <span>
                    {t.lineByLine}
                    <small id={`${id}-lines`}>{t.lineByLineHint}</small>
                  </span>
                </label>
                <label className="case-option">
                  <input
                    type="checkbox"
                    checked={stripAccents}
                    aria-describedby={`${id}-accents`}
                    onChange={(event) => {
                      session.setStripAccents(event.target.checked);
                    }}
                  />
                  <span>
                    {t.stripAccents}
                    <small id={`${id}-accents`}>{t.stripAccentsHint}</small>
                  </span>
                </label>
              </div>
            </section>

            <section className="case-card" aria-labelledby={`${id}-results`}>
              <h2 id={`${id}-results`} className="case-results-title">
                {t.results}
              </h2>
              <ul className="case-list">
                {CASE_STYLES.map((style) => {
                  const name = t.cases[style];
                  const value = results[style];
                  const chosen = highlight === style;
                  return (
                    <li key={style} className={chosen ? 'is-chosen' : undefined}>
                      <div className="case-row-head">
                        <button
                          type="button"
                          className="case-name"
                          aria-pressed={chosen}
                          aria-label={t.highlight(name)}
                          onClick={() => {
                            choose(style);
                          }}
                        >
                          {name}
                        </button>
                        <small>{t.hints[style]}</small>
                        {chosen && <span className="case-chosen">{t.highlighted}</span>}
                        <button
                          type="button"
                          className="btn btn-ghost btn-small case-copy"
                          disabled={value === '' || clipboard === undefined}
                          aria-label={t.copyCase(name)}
                          onClick={() => {
                            copy(style);
                          }}
                        >
                          <Icon name={copied === style ? 'check' : 'copy'} size={16} />
                          {copied === style ? t.copied : t.copy}
                        </button>
                      </div>
                      {value === '' ? (
                        <p className="case-value is-empty">{t.empty}</p>
                      ) : (
                        <code className="case-value" aria-label={name}>
                          {value}
                        </code>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </div>
      </div>
      <div className="case-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}
