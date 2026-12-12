import { useEffect, useRef } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import type { Separator } from '../../engines/random/PassphrasePolicy';
import { Icon } from '../../ui/icons';
import type { PasswordsMode, PasswordsResult } from './PasswordsSession';
import { StrengthLine } from './StrengthLine';
import { texts } from './texts';
import { ValueText } from './ValueText';
import { MASK } from './valueParts';

export interface ResultActions {
  readonly onNew: () => void;
  readonly onCopy: () => void;
  readonly onRetry: () => void;
  readonly onToggleMask: () => void;
}

interface ResultCardProps extends ResultActions {
  readonly mode: PasswordsMode;
  readonly result: PasswordsResult;
  readonly separator: Separator;
  readonly masked: boolean;
  readonly copied: boolean;
  /** False on a phone: New and Copy move to the bar at the bottom (spec § 3). */
  readonly withActions: boolean;
  readonly newRef?: React.Ref<HTMLButtonElement>;
}

/** New and Copy, in the card on a computer, in the bottom bar on a phone. */
export function MainActions({
  canCopy,
  copied,
  onNew,
  onCopy,
  newRef,
}: {
  readonly canCopy: boolean;
  readonly copied: boolean;
  readonly onNew: () => void;
  readonly onCopy: () => void;
  readonly newRef?: React.Ref<HTMLButtonElement> | undefined;
}): React.JSX.Element {
  const t = useMessages(texts);
  return (
    <>
      <button
        ref={newRef}
        type="button"
        className="btn btn-ghost"
        aria-keyshortcuts="Control+Enter"
        onClick={onNew}
      >
        <Icon name="refresh" size={18} />
        {t.newOne}
      </button>
      <button type="button" className="btn btn-accent" disabled={!canCopy} onClick={onCopy}>
        <Icon name={copied ? 'check' : 'copy'} size={18} />
        {copied ? t.copied : t.copy}
      </button>
    </>
  );
}

/** The value drawn in large, its strength, and what to do with it. */
export function ResultCard({
  mode,
  result,
  separator,
  masked,
  copied,
  withActions,
  newRef,
  onNew,
  onCopy,
  onRetry,
  onToggleMask,
}: ResultCardProps): React.JSX.Element {
  const t = useMessages(texts);
  const locale = useLocale();
  const ready = result.status === 'ready';
  const first = ready ? result.values[0] : undefined;

  let value: React.JSX.Element;
  if (result.status === 'ready' && first !== undefined) {
    value = (
      // `output` is a live region: the value is never read aloud on its own (spec § 3).
      <output
        className={`pw-value pw-value-${mode}${masked ? ' is-hidden' : ''}`}
        aria-label={masked ? t.hidden : t.value[mode]}
        aria-live="off"
      >
        <ValueText value={first} mode={mode} separator={separator} masked={masked} />
      </output>
    );
  } else if (result.status === 'loading') {
    value = (
      <p className="pw-value pw-value-wait" aria-busy="true">
        {t.loading}
      </p>
    );
  } else if (result.status === 'error') {
    value = (
      <div className="pw-value pw-value-error">
        <p role="alert">{t.errors[result.error]}</p>
        {result.error === 'list-failed' && (
          <button type="button" className="btn btn-ghost btn-small" onClick={onRetry}>
            {t.retry}
          </button>
        )}
      </div>
    );
  } else {
    value = (
      <p className="pw-value pw-value-wait" aria-hidden="true">
        —
      </p>
    );
  }

  return (
    <div className="pw-card pw-result">
      <div className="pw-result-top">
        {value}
        <div className="pw-result-actions">
          {ready && (
            <button
              type="button"
              className="icon-button"
              aria-label={masked ? t.show : t.hide}
              onClick={onToggleMask}
            >
              <Icon name={masked ? 'eye' : 'eye-off'} size={20} />
            </button>
          )}
          {withActions && (
            <MainActions
              canCopy={ready}
              copied={copied}
              onNew={onNew}
              onCopy={onCopy}
              newRef={newRef}
            />
          )}
        </div>
      </div>
      {mode === 'pin' ? (
        ready && (
          <p className="pw-pin-count">
            <strong>{t.pinCount(Number(result.combinations).toLocaleString(locale))}</strong>
            <span>{t.pinNote}</span>
          </p>
        )
      ) : (
        <StrengthLine
          {...(ready ? { strength: { bits: result.bits, level: result.level } } : {})}
        />
      )}
    </div>
  );
}

/** When the clipboard refuses (E2): the value, selected, to copy by hand. */
export function CopyFallback({
  text,
  masked,
  ref,
}: {
  readonly text: string;
  /** Hidden like the card: dots until Show (A5). */
  readonly masked: boolean;
  readonly ref?: React.Ref<HTMLDivElement>;
}): React.JSX.Element {
  const t = useMessages(texts);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [text, masked]);
  return (
    <div className="pw-copy-fallback" ref={ref}>
      <p role="alert">{t.copyFailed}</p>
      <input
        ref={field}
        className="pw-input"
        readOnly
        value={masked ? MASK : text}
        aria-label={t.copyField}
      />
    </div>
  );
}
