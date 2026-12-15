import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { Color } from '../../engines/color/Color';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { ColorInput } from './ColorInput';
import type { ColorContrastSession } from './ColorContrastSession';
import { COLOR_CONTRAST_ID } from './definition';
import { Preview } from './Preview';
import { Results } from './Results';
import { SuggestionsCard } from './SuggestionsCard';
import { texts } from './texts';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

export interface ColorContrastProps {
  readonly session: ColorContrastSession;
  readonly clipboard: ClipboardAccess | undefined;
}

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/**
 * The color contrast tool: two colours, their WCAG ratio and levels as they are typed, a
 * preview, and the nearest colours that pass. Nothing leaves the page, nothing is kept.
 */
export function ColorContrast({ session, clipboard }: ColorContrastProps): React.JSX.Element {
  const t = texts[useLocale()];
  const state = useStore(session);
  const id = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { check, suggestions } = state;

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  function announce(message: string): void {
    setStatus((previous) => nextStatus(previous, message));
  }

  function copy(color: Color): void {
    if (clipboard === undefined) return;
    const hex = color.toHex();
    clipboard.writeText(hex).then(
      () => {
        setCopied(hex);
        announce(t.suggestions.copiedStatus(hex));
        window.clearTimeout(copiedTimer.current);
        copiedTimer.current = window.setTimeout(() => {
          setCopied(null);
        }, COPIED_MS);
      },
      () => undefined,
    );
  }

  return (
    <>
      <div className="cc">
        <ToolBand
          toolId={COLOR_CONTRAST_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="eye"
          tint="blue"
        />
        <p className="visually-hidden" role="status" id={`${id}-status`}>
          {status}
        </p>
        <div className="cc-work">
          <div className="cc-col">
            <section className="cc-card cc-colors" aria-label={t.colors}>
              <ColorInput
                label={t.sides.text}
                field={state.text}
                placeholder={t.placeholder}
                pickLabel={t.pick(t.sides.text)}
                problem={t.unreadable}
                onChange={(input) => {
                  session.setColor('text', input);
                }}
              />
              <button
                type="button"
                className="btn btn-ghost cc-swap"
                onClick={() => {
                  session.swap();
                  announce(t.swapped);
                }}
              >
                <Icon name="swap" size={18} />
                {t.swap}
              </button>
              <ColorInput
                label={t.sides.background}
                field={state.background}
                placeholder={t.placeholder}
                pickLabel={t.pick(t.sides.background)}
                problem={t.unreadable}
                onChange={(input) => {
                  session.setColor('background', input);
                }}
              />
            </section>

            {check === undefined ||
            state.text.color === undefined ||
            state.background.color === undefined ? (
              <p className="cc-empty">{t.empty}</p>
            ) : (
              <>
                <Preview text={state.text.color} background={state.background.color} />
                <Results
                  check={check}
                  textBlended={!state.text.color.isOpaque}
                  backgroundBlended={!state.background.color.isOpaque}
                />
                {suggestions === undefined ? (
                  <p className="cc-empty">{t.suggestions.allMet}</p>
                ) : (
                  <SuggestionsCard
                    suggestions={suggestions}
                    copied={copied}
                    onCopy={copy}
                    onUse={(side, color) => {
                      session.useColor(side, color);
                      announce(t.suggestions.usedStatus(t.sides[side], color.toHex()));
                    }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <div className="cc-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}
