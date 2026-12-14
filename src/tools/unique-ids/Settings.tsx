import { useId } from 'react';

import { useMessages } from '../../app/i18n/translations';
import {
  NANOID_ALPHABETS,
  NANOID_LENGTH,
  alphabetOf,
  type NanoIdAlphabetName,
  type NanoIdOptions,
} from '../../engines/ids/NanoId';
import type { UuidFormat } from '../../engines/ids/Uuid';
import { Icon } from '../../ui/icons';
import { NumberField } from './NumberField';
import { texts } from './texts';
import { COUNT, type IdKind, type UlidOptions } from './UniqueIdsSession';

const ALPHABETS: readonly NanoIdAlphabetName[] = [
  ...(Object.keys(NANOID_ALPHABETS) as (keyof typeof NANOID_ALPHABETS)[]),
  'custom',
];

interface SettingsProps {
  readonly kind: IdKind;
  readonly uuid: UuidFormat;
  readonly ulid: UlidOptions;
  readonly nanoid: NanoIdOptions;
  readonly count: number;
  readonly alphabetTooSmall: boolean;
  readonly onUuid: (change: Partial<UuidFormat>) => void;
  readonly onUlid: (change: Partial<UlidOptions>) => void;
  readonly onNanoId: (change: Partial<NanoIdOptions>) => void;
  readonly onCount: (count: number) => void;
}

function Check({
  label,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}): React.JSX.Element {
  return (
    <label className="uid-check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

/** The settings of the kind shown, and how many IDs to draw. */
export function Settings({
  kind,
  uuid,
  ulid,
  nanoid,
  count,
  alphabetTooSmall,
  onUuid,
  onUlid,
  onNanoId,
  onCount,
}: SettingsProps): React.JSX.Element {
  const t = useMessages(texts);
  const id = useId();
  const size = alphabetOf(nanoid).length;

  return (
    <section className="uid-card uid-settings" aria-label={t.settings}>
      <div className="uid-settings-grid">
        {(kind === 'uuid-v4' || kind === 'uuid-v7') && (
          <fieldset className="uid-field">
            <legend>{t.format}</legend>
            <div className="uid-checks">
              <Check
                label={t.uppercase}
                checked={uuid.uppercase}
                onChange={(uppercase) => {
                  onUuid({ uppercase });
                }}
              />
              <Check
                label={t.hyphens}
                checked={uuid.hyphens}
                onChange={(hyphens) => {
                  onUuid({ hyphens });
                }}
              />
              <Check
                label={t.braces}
                checked={uuid.braces}
                onChange={(braces) => {
                  onUuid({ braces });
                }}
              />
            </div>
          </fieldset>
        )}
        {kind === 'ulid' && (
          <fieldset className="uid-field">
            <legend>{t.format}</legend>
            <Check
              label={t.lowercase}
              checked={ulid.lowercase}
              onChange={(lowercase) => {
                onUlid({ lowercase });
              }}
            />
          </fieldset>
        )}
        {kind === 'nanoid' && (
          <>
            <NumberField
              label={t.length}
              value={nanoid.length}
              min={NANOID_LENGTH.min}
              max={NANOID_LENGTH.max}
              slider
              onChange={(length) => {
                onNanoId({ length });
              }}
            />
            <div className="uid-field">
              <label className="uid-field-label" htmlFor={`${id}-alphabet`}>
                {t.alphabet}
              </label>
              <div className="uid-select">
                <select
                  id={`${id}-alphabet`}
                  value={nanoid.alphabet}
                  aria-describedby={`${id}-size`}
                  onChange={(event) => {
                    onNanoId({ alphabet: event.target.value as NanoIdAlphabetName });
                  }}
                >
                  {ALPHABETS.map((name) => (
                    <option key={name} value={name}>
                      {t.alphabets[name]}
                    </option>
                  ))}
                </select>
                <Icon name="chevron-down" size={16} />
              </div>
              <p className="uid-hint" id={`${id}-size`}>
                {nanoid.alphabet === 'custom' ? '' : t.alphabetSize(size)}
              </p>
            </div>
            {nanoid.alphabet === 'custom' && (
              <div className="uid-field uid-field-wide">
                <label className="uid-field-label" htmlFor={`${id}-custom`}>
                  {t.customField}
                </label>
                <input
                  id={`${id}-custom`}
                  className="uid-input"
                  value={nanoid.custom}
                  placeholder={t.customPlaceholder}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={alphabetTooSmall}
                  aria-describedby={`${id}-custom-hint`}
                  onChange={(event) => {
                    onNanoId({ custom: event.target.value });
                  }}
                />
                <p
                  className={alphabetTooSmall ? 'uid-field-error' : 'uid-hint'}
                  id={`${id}-custom-hint`}
                  role="status"
                >
                  {alphabetTooSmall && <Icon name="alert" size={16} />}
                  {alphabetTooSmall
                    ? t.alphabetTooSmall
                    : `${t.alphabetSize(size)}. ${t.customHint}`}
                </p>
              </div>
            )}
          </>
        )}
        <NumberField
          label={t.count}
          value={count}
          min={COUNT.min}
          max={COUNT.max}
          hint={t.countHint}
          onChange={onCount}
        />
      </div>
    </section>
  );
}
