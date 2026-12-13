import { useId, useState } from 'react';

import { useMessages } from '../../app/i18n/translations';
import { CHAR_KINDS, type CharKind } from '../../engines/random/CharacterSet';
import {
  PASSWORD_LENGTH,
  type PasswordOptions,
  type PolicyIssue,
} from '../../engines/random/PasswordPolicy';
import { Icon } from '../../ui/icons';
import { NumberField } from './NumberField';
import { COUNT } from './PasswordsSession';
import { texts } from './texts';

const SAMPLES: Readonly<Record<CharKind, string>> = {
  lower: 'a-z',
  upper: 'A-Z',
  digit: '0-9',
  symbol: '!#$%',
};

interface PasswordSettingsProps {
  readonly options: PasswordOptions;
  readonly count: number;
  readonly issues: readonly PolicyIssue[];
  readonly onChange: (change: Partial<PasswordOptions>) => void;
  readonly onCount: (count: number) => void;
}

/** Length, kinds of characters, how many; symbols and exclusions under "More settings". */
export function PasswordSettings({
  options,
  count,
  issues,
  onChange,
  onCount,
}: PasswordSettingsProps): React.JSX.Element {
  const t = useMessages(texts);
  const id = useId();
  const [moreOpen, setMoreOpen] = useState(false);
  const emptyKinds = issues.flatMap((issue) => (issue.code === 'kind-empty' ? [issue.kind] : []));
  // The symbols list is at fault when it is empty; otherwise the exclusions are.
  const symbolsError =
    emptyKinds.includes('symbol') && options.symbols === '' ? t.kindEmpty.symbol : undefined;
  const excludeErrors = emptyKinds
    .filter((kind) => !(kind === 'symbol' && symbolsError !== undefined))
    .map((kind) => t.kindEmpty[kind]);
  // A setting at fault is never folded away: the button says why it does not fold.
  const forcedOpen = emptyKinds.length > 0;
  const open = moreOpen || forcedOpen;
  const faultId = symbolsError === undefined ? `${id}-exclude-hint` : `${id}-symbols-hint`;
  const lastKind = options.kinds.length === 1 ? options.kinds[0] : undefined;

  function toggleKind(kind: CharKind, on: boolean): void {
    onChange({
      kinds: on ? [...options.kinds, kind] : options.kinds.filter((other) => other !== kind),
    });
  }

  return (
    <section className="pw-card pw-settings" aria-label={t.settings}>
      <div className="pw-settings-grid">
        <NumberField
          label={t.length}
          value={options.length}
          min={PASSWORD_LENGTH.min}
          max={PASSWORD_LENGTH.max}
          slider
          onChange={(length) => {
            onChange({ length });
          }}
        />
        <fieldset className="pw-field">
          <legend>{t.characters}</legend>
          <div className="pw-checks">
            {CHAR_KINDS.map((kind) => {
              const checked = options.kinds.includes(kind);
              const locked = lastKind === kind;
              return (
                <label key={kind} className={`pw-check${locked ? ' is-locked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={locked}
                    aria-describedby={locked ? `${id}-last` : undefined}
                    onChange={(event) => {
                      toggleKind(kind, event.target.checked);
                    }}
                  />
                  {t.kinds[kind]} <small aria-hidden="true">{SAMPLES[kind]}</small>
                </label>
              );
            })}
            <label className="pw-check pw-check-wide">
              <input
                type="checkbox"
                checked={options.avoidAmbiguous}
                onChange={(event) => {
                  onChange({ avoidAmbiguous: event.target.checked });
                }}
              />
              {t.avoidAmbiguous} <small>I l 1 O 0</small>
            </label>
          </div>
          {/* Always there, so the line is read out when it appears (review 14). */}
          <p className="pw-hint" id={`${id}-last`} role="status">
            {lastKind === undefined ? '' : t.lastKind}
          </p>
        </fieldset>
        <NumberField
          label={t.count}
          value={count}
          min={COUNT.min}
          max={COUNT.max}
          hint={t.countHint}
          onChange={onCount}
        />
      </div>
      <div className="pw-settings-foot">
        <button
          type="button"
          className="pw-more"
          aria-expanded={open}
          aria-controls={`${id}-more`}
          disabled={forcedOpen}
          aria-describedby={forcedOpen ? faultId : undefined}
          onClick={() => {
            setMoreOpen(!moreOpen);
          }}
        >
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={18} />
          {t.more}
        </button>
      </div>
      <div className="pw-more-panel" id={`${id}-more`} hidden={!open}>
        <div className="pw-field">
          <label className="pw-field-label" htmlFor={`${id}-symbols`}>
            {t.symbolsField}
          </label>
          <input
            id={`${id}-symbols`}
            className="pw-input"
            value={options.symbols}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={symbolsError !== undefined}
            aria-describedby={`${id}-symbols-hint`}
            onChange={(event) => {
              onChange({ symbols: event.target.value });
            }}
          />
          {symbolsError === undefined ? (
            <p className="pw-hint" id={`${id}-symbols-hint`}>
              {t.symbolsHint}
            </p>
          ) : (
            <p className="pw-field-error" id={`${id}-symbols-hint`} role="alert">
              <Icon name="alert" size={16} />
              {symbolsError}
            </p>
          )}
        </div>
        <div className="pw-field">
          <label className="pw-field-label" htmlFor={`${id}-exclude`}>
            {t.exclude}
          </label>
          <input
            id={`${id}-exclude`}
            className="pw-input"
            value={options.exclude}
            placeholder={t.excludePlaceholder}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={excludeErrors.length > 0}
            aria-describedby={`${id}-exclude-hint`}
            onChange={(event) => {
              onChange({ exclude: event.target.value });
            }}
          />
          {excludeErrors.length === 0 ? (
            <p className="pw-hint" id={`${id}-exclude-hint`}>
              {t.excludeHint}
            </p>
          ) : (
            <p className="pw-field-error" id={`${id}-exclude-hint`} role="alert">
              <Icon name="alert" size={16} />
              {excludeErrors.join(' ')}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
