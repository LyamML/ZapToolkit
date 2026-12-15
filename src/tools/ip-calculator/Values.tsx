import { useContext, useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { Icon } from '../../ui/icons';
import { CopyContext } from './copier';
import { texts } from './texts';

/** A button that copies `text`, named after what it copies. */
export function CopyButton({
  id,
  text,
  label,
}: {
  readonly id: string;
  readonly text: string;
  readonly label: string;
}): React.JSX.Element {
  const t = texts[useLocale()];
  const { copy, copied } = useContext(CopyContext);
  const done = copied === id;
  return (
    <button
      type="button"
      className="icon-button ipc-copy"
      aria-label={done ? t.copied : t.copyOf(label)}
      title={t.copy}
      onClick={() => {
        copy(id, text, label);
      }}
    >
      <Icon name={done ? 'check' : 'copy'} size={18} />
    </button>
  );
}

/** A button that copies a whole list, one value per line. */
export function CopyAllButton({
  values,
}: {
  readonly values: readonly string[];
}): React.JSX.Element {
  const t = texts[useLocale()];
  const { copy, copied } = useContext(CopyContext);
  const done = copied === 'all';
  return (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      onClick={() => {
        copy('all', values.join('\n'), t.allCopied);
      }}
    >
      <Icon name={done ? 'check' : 'copy'} size={16} />
      {done ? t.copied : t.copyAll}
    </button>
  );
}

export interface ValueRow {
  readonly label: string;
  readonly value: string;
  /** Written in the monospaced font, and copyable: addresses and numbers. */
  readonly code?: boolean;
}

/** Results as label and value, each value with its copy button. */
export function Values({
  rows,
  label,
}: {
  readonly rows: readonly ValueRow[];
  readonly label: string;
}): React.JSX.Element {
  const id = useId();
  return (
    <dl className="ipc-values" aria-label={label}>
      {rows.map((row, index) => (
        <div key={row.label} className="ipc-value-row">
          <dt>{row.label}</dt>
          <dd className={row.code === false ? undefined : 'ipc-code'}>{row.value}</dd>
          {row.code !== false && (
            <CopyButton id={`${id}-${String(index)}`} text={row.value} label={row.label} />
          )}
        </div>
      ))}
    </dl>
  );
}

/** A labelled text field, with its hint or, in its place, what is wrong. */
export function Field({
  label,
  value,
  onChange,
  hint,
  error,
  placeholder,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly hint?: string | undefined;
  readonly error?: string | undefined;
  readonly placeholder?: string | undefined;
}): React.JSX.Element {
  const id = useId();
  const described = error !== undefined || hint !== undefined ? `${id}-hint` : undefined;
  return (
    <div className="ipc-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="ipc-input"
        type="text"
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        inputMode="text"
        aria-invalid={error !== undefined}
        aria-describedby={described}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {error === undefined ? (
        hint !== undefined && (
          <p className="ipc-hint" id={described}>
            {hint}
          </p>
        )
      ) : (
        <p className="ipc-error" id={described}>
          <Icon name="alert" size={16} />
          {error}
        </p>
      )}
    </div>
  );
}
