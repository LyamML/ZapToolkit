import { useId, type ReactNode } from 'react';

/** Most characters a field takes (D-043): beyond, the capacity refuses the content anyway. */
export const MAX_INPUT_CHARS = 4000;

interface RangeFieldProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** The value as read out and shown on the right of the label ("4 modules", "1 024 px"). */
  readonly valueText: string;
  readonly onChange: (value: number) => void;
  readonly hint?: string | undefined;
}

/** A slider with its value written beside the label (margin, PNG size). */
export function RangeField({
  label,
  value,
  min,
  max,
  step,
  valueText,
  onChange,
  hint,
}: RangeFieldProps): React.JSX.Element {
  const id = useId();
  const hintId = `${id}-hint`;
  // The filled part of the track, from the CSSOM, which the CSP allows.
  const filled = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div className="qr-field">
      <span className="qr-field-head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{valueText}</output>
      </span>
      <input
        id={id}
        className="qr-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--filled': `${String(filled)}%` } as React.CSSProperties}
        aria-valuetext={valueText}
        aria-describedby={hint === undefined ? undefined : hintId}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
      />
      {hint !== undefined && (
        <p id={hintId} className="qr-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** The sentence of the field's issue, once the field has been touched. */
  readonly error?: string | undefined;
  readonly hint?: string;
  readonly type?: 'text' | 'email' | 'tel' | 'url' | 'date' | 'datetime-local';
  readonly multiline?: boolean;
  /** Lines of a multiline field. */
  readonly rows?: number;
  readonly autoComplete?: string;
  readonly wide?: boolean;
  readonly onBlur?: () => void;
}

/** A labelled field, its hint and its error linked to it for screen readers. */
export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  type = 'text',
  multiline = false,
  rows = 3,
  autoComplete = 'off',
  wide = false,
  onBlur,
}: TextFieldProps): React.JSX.Element {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const described = [hint === undefined ? '' : hintId, error === undefined ? '' : errorId]
    .filter((part) => part !== '')
    .join(' ');
  const common = {
    id,
    className: 'qr-input',
    value,
    maxLength: MAX_INPUT_CHARS,
    autoComplete,
    'aria-invalid': error !== undefined,
    'aria-describedby': described === '' ? undefined : described,
    onBlur,
  };
  return (
    <div className={wide ? 'qr-field qr-field-wide' : 'qr-field'}>
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          {...common}
          rows={rows}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      ) : (
        <input
          {...common}
          type={type}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
      {hint !== undefined && (
        <p id={hintId} className="qr-hint">
          {hint}
        </p>
      )}
      {error !== undefined && (
        <p id={errorId} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

interface ChoiceProps<T extends string> {
  readonly legend: string;
  readonly name: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: ReactNode }[];
  readonly onChange: (value: T) => void;
  readonly hint?: string;
  readonly disabled?: boolean;
}

/** A row of radio buttons drawn as segments (security, level, logo size…). */
export function Segmented<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  hint,
  disabled = false,
}: ChoiceProps<T>): React.JSX.Element {
  return (
    <fieldset className="qr-segmented">
      <legend>{legend}</legend>
      <div className="qr-seg">
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              disabled={disabled}
              onChange={() => {
                onChange(option.value);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint !== undefined && <p className="qr-hint">{hint}</p>}
    </fieldset>
  );
}

interface CheckProps {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

export function Check({ label, hint, checked, onChange }: CheckProps): React.JSX.Element {
  return (
    <label className="qr-check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span className="qr-check-text">
        {label}
        {hint !== undefined && <span>{hint}</span>}
      </span>
    </label>
  );
}
