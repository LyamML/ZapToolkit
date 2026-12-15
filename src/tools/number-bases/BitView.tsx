import { useId, useRef, useState } from 'react';

import { useMessages } from '../../app/i18n/translations';
import {
  BIT_WIDTHS,
  BitWidth,
  bitLength,
  type BitWidthSize,
} from '../../engines/number-bases/BitWidth';
import type { NumberBasesState } from './NumberBasesSession';
import { texts } from './texts';

interface BitViewProps {
  readonly state: NumberBasesState;
  readonly onToggle: (bit: number) => void;
  readonly onWidth: (width: BitWidthSize) => void;
  readonly onSigned: (signed: boolean) => void;
}

/** The first bit of each byte, from the most significant byte down. */
function byteHighs(width: number): number[] {
  return Array.from({ length: width / 8 }, (_, index) => width - 1 - index * 8);
}

/**
 * The bits of the number in 8, 16, 32 or 64 bits, each one a button that flips it. The bits
 * are one stop of the Tab key: the arrow keys, Home and End move between them (the
 * pattern of a toolbar), so a 64-bit number is not 64 stops.
 */
export function BitView({ state, onToggle, onWidth, onSigned }: BitViewProps): React.JSX.Element {
  const t = useMessages(texts);
  const name = useId();
  const { bitView, width, signed, value } = state;
  const [active, setActive] = useState<number | undefined>(undefined);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  // Where the Tab key lands: the last bit used, the most significant one at first.
  const current = Math.min(active ?? width - 1, width - 1);
  const shown = value ?? 0n;

  function move(to: number): void {
    const bit = Math.min(width - 1, Math.max(0, to));
    setActive(bit);
    buttons.current.get(bit)?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent, bit: number): void {
    const target =
      event.key === 'ArrowLeft'
        ? bit + 1
        : event.key === 'ArrowRight'
          ? bit - 1
          : event.key === 'Home'
            ? width - 1
            : event.key === 'End'
              ? 0
              : undefined;
    if (target !== undefined) {
      event.preventDefault();
      move(target);
    }
  }

  return (
    <section className="nb-card nb-bits" aria-labelledby={`${name}-title`}>
      <div className="nb-card-head">
        <h2 id={`${name}-title`}>{t.bitsTitle}</h2>
      </div>
      <div className="nb-bits-controls">
        <fieldset className="nb-widths">
          <legend className="visually-hidden">{t.width}</legend>
          {BIT_WIDTHS.map((option) => {
            const fits = new BitWidth(option).fits(shown, signed);
            return (
              <label key={option} title={fits ? undefined : t.widthTooSmall}>
                <input
                  type="radio"
                  name={`${name}-width`}
                  value={option}
                  checked={width === option}
                  disabled={!fits}
                  onChange={() => {
                    onWidth(option);
                  }}
                />
                <span>{t.widthOption(option)}</span>
              </label>
            );
          })}
        </fieldset>
        <label className="nb-check">
          <input
            type="checkbox"
            checked={signed}
            onChange={(event) => {
              onSigned(event.target.checked);
            }}
          />
          {t.signed}
        </label>
      </div>

      {bitView.status === 'ready' ? (
        <>
          <p className="nb-hint" id={`${name}-hint`}>
            {t.bitsHint}
          </p>
          <div
            className="nb-bytes"
            role="group"
            aria-label={t.bitsOf}
            aria-describedby={`${name}-hint`}
          >
            {byteHighs(bitView.width).map((high, index) => (
              <div
                key={high}
                className="nb-byte"
                role="group"
                aria-label={t.byte(index + 1, high, high - 7)}
              >
                {Array.from({ length: 8 }, (_, offset) => {
                  const bit = high - offset;
                  const on = bitView.bits[bitView.width - 1 - bit] === 1;
                  return (
                    <button
                      key={bit}
                      type="button"
                      ref={(element) => {
                        if (element === null) buttons.current.delete(bit);
                        else buttons.current.set(bit, element);
                      }}
                      className={`nb-bit${on ? ' is-on' : ''}`}
                      aria-pressed={on}
                      aria-label={t.bit(bit)}
                      tabIndex={bit === current ? 0 : -1}
                      onClick={() => {
                        setActive(bit);
                        onToggle(bit);
                      }}
                      onKeyDown={(event) => {
                        onKeyDown(event, bit);
                      }}
                    >
                      <span className="nb-bit-digit" aria-hidden="true">
                        {on ? 1 : 0}
                      </span>
                      <span className="nb-bit-index" aria-hidden="true">
                        {bit}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="nb-bits-big">
          <p role="status">{t.tooBig(bitView.needed)}</p>
          {signed && value !== undefined && value >= 0n && bitLength(value) <= 64 && (
            <p className="nb-hint">{t.tooBigSigned}</p>
          )}
        </div>
      )}
    </section>
  );
}
