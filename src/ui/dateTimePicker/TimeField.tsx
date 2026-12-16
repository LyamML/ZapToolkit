import { useState } from 'react';

import { timeMax, type TimePart } from './CivilDate';

interface TimeFieldProps {
  readonly part: TimePart;
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** Enter: the picker applies its value. */
  readonly onEnter: () => void;
}

/**
 * Hours, minutes or seconds on two digits (24 h): typed, or stepped with Up and Down,
 * which go round (59 then 0), Home and End (WAI-ARIA spin button). A typed number
 * counts as soon as it is valid; one too high is dropped when the field is left.
 */
export function TimeField({
  part,
  label,
  value,
  onChange,
  onEnter,
}: TimeFieldProps): React.JSX.Element {
  const max = timeMax(part);
  // What is being typed, until the field is left; the value otherwise.
  const [typed, setTyped] = useState<string | undefined>(undefined);

  function step(next: number): void {
    setTyped(undefined);
    onChange(((next % (max + 1)) + max + 1) % (max + 1));
  }

  function handleKey(event: React.KeyboardEvent<HTMLInputElement>): void {
    const moves: Readonly<Record<string, () => void>> = {
      ArrowUp: () => {
        step(value + 1);
      },
      ArrowDown: () => {
        step(value - 1);
      },
      Home: () => {
        step(0);
      },
      End: () => {
        step(max);
      },
      Enter: onEnter,
    };
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    move();
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      role="spinbutton"
      className="dtp-time-field"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      maxLength={2}
      autoComplete="off"
      value={typed ?? String(value).padStart(2, '0')}
      onFocus={(event) => {
        event.currentTarget.select();
      }}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').slice(0, 2);
        setTyped(digits);
        const number = Number(digits);
        if (digits !== '' && number <= max) onChange(number);
      }}
      onBlur={() => {
        setTyped(undefined);
      }}
      onKeyDown={handleKey}
    />
  );
}
