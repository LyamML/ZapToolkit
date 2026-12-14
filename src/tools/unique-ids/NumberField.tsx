import { useId, useState } from 'react';

import { useMessages } from '../../app/i18n/translations';
import { texts } from './texts';
import { clampInteger } from './UniqueIdsSession';

interface NumberFieldProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
  /** A slider under the field, tied to it: the field stays for the keyboard. */
  readonly slider?: boolean;
  /** A short line under the field. */
  readonly hint?: string;
}

/**
 * A whole number between two bounds. A value typed within the bounds applies at once; any
 * other (0, 5000, "abc") is brought within them when the field is left, with a hint.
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
    <div className="uid-field">
      <div className="uid-field-head">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          className="uid-num"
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
            className="uid-range"
            type="range"
            min={min}
            max={max}
            step={1}
            value={value}
            aria-label={label}
            style={
              {
                '--uid-fill': `${String(((value - min) / (max - min)) * 100)}%`,
              } as React.CSSProperties
            }
            onChange={(event) => {
              setClamped(false);
              setDraft(null);
              onChange(Number(event.target.value));
            }}
          />
          <div className="uid-range-ends" aria-hidden="true">
            <span>{min}</span>
            <span>{max}</span>
          </div>
        </>
      )}
      {/* Always there, so a hint that changes ("Between 1 and 1000.") is read out. */}
      <p className="uid-hint" id={`${id}-hint`} role="status">
        {shownHint}
      </p>
    </div>
  );
}
