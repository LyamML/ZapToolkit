import { useId, useState } from 'react';

import { useMessages } from '../../app/i18n/translations';
import { clampInteger } from './PasswordsSession';
import { texts } from './texts';

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
  /** A slider under the field, tied to it (spec A1): the field stays for the keyboard. */
  readonly slider?: boolean;
  /** A short line under the field. */
  readonly hint?: string;
}

/**
 * A whole number between two bounds. A value typed within the bounds applies at once; any
 * other (0, 500, "abc") is brought within them when the field is left, with a hint (E5).
 */
export function NumberField({
  label,
  value,
  min,
  max,
  onChange,
  slider = false,
  hint,
}: NumberFieldProps): React.JSX.Element {
  const t = useMessages(texts);
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [clamped, setClamped] = useState(false);
  const shownHint = clamped ? t.range(min, max) : hint;

  function type(text: string): void {
    setDraft(text);
    const typed = Number(text);
    if (text.trim() !== '' && Number.isInteger(typed) && typed >= min && typed <= max) {
      setClamped(false);
      if (typed !== value) onChange(typed);
    }
  }

  function leave(): void {
    if (draft === null) return;
    const typed = Number(draft);
    const kept = draft.trim() === '' ? value : clampInteger(typed, { min, max });
    setClamped(draft.trim() === '' || kept !== typed);
    setDraft(null);
    if (kept !== value) onChange(kept);
  }

  return (
    <div className="pw-field">
      <div className="pw-field-head">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          className="pw-num"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={draft ?? String(value)}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            type(event.target.value);
          }}
          onBlur={leave}
          onKeyDown={(event) => {
            if (event.key === 'Enter') leave();
          }}
        />
      </div>
      {slider && (
        <>
          <input
            className="pw-range"
            type="range"
            min={min}
            max={max}
            step={1}
            value={value}
            aria-label={label}
            style={
              {
                '--pw-fill': `${String(((value - min) / (max - min)) * 100)}%`,
              } as React.CSSProperties
            }
            onChange={(event) => {
              setClamped(false);
              setDraft(null);
              onChange(Number(event.target.value));
            }}
          />
          <div className="pw-range-ends" aria-hidden="true">
            <span>{min}</span>
            <span>{max}</span>
          </div>
        </>
      )}
      {/* Always there, so a hint that changes ("Between 4 and 128.") is read out. */}
      <p className="pw-hint" id={`${id}-hint`} role="status">
        {shownHint}
      </p>
    </div>
  );
}
