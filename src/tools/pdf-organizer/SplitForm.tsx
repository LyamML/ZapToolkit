import { useId, useState, type SyntheticEvent } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';
import type { SplitMode } from './PdfOrganizerSession';

const messages = defineMessages({
  en: {
    wholeNumber: 'Enter a whole number of pages, 1 or more.',
    ranges: 'By ranges, one part per range',
    every: 'Every N pages',
    each: 'Page by page',
    legend: 'How to split',
    rangesField: 'Ranges',
    sizeField: 'Pages per part',
  },
  fr: {
    wholeNumber: 'Indique un nombre entier de pages, 1 ou plus.',
    ranges: 'Par plages, une partie par plage',
    every: 'Toutes les N pages',
    each: 'Page par page',
    legend: 'Comment découper',
    rangesField: 'Plages',
    sizeField: 'Pages par partie',
  },
});

interface SplitFormProps {
  /** Id of the form, so that a button elsewhere on the page can submit it. */
  readonly id?: string | undefined;
  readonly error: string;
  readonly onError: (message: string) => void;
  readonly onSplit: (mode: SplitMode) => void;
  /** Its own submit button; left out when the page's main button submits the form. */
  readonly submitLabel?: string | undefined;
  readonly disabled: boolean;
}

/** How to cut the new PDF into several files: by ranges, every N pages, or page by page. */
export function SplitForm({
  id,
  error,
  onError,
  onSplit,
  submitLabel,
  disabled,
}: SplitFormProps): React.JSX.Element {
  const t = useMessages(messages);
  const ids = { name: useId(), error: useId() };
  const [kind, setKind] = useState<SplitMode['kind']>('ranges');
  const [ranges, setRanges] = useState('');
  const [size, setSize] = useState('1');
  const describedBy = error === '' ? undefined : ids.error;

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (kind === 'ranges') {
      onSplit({ kind: 'ranges', input: ranges });
    } else if (kind === 'every') {
      const count = Number(size);
      if (!Number.isInteger(count) || count < 1) {
        onError(t.wholeNumber);
        return;
      }
      onSplit({ kind: 'every', size: count });
    } else {
      onSplit({ kind: 'each' });
    }
  }

  const choices: [SplitMode['kind'], string][] = [
    ['ranges', t.ranges],
    ['every', t.every],
    ['each', t.each],
  ];

  return (
    <form id={id} onSubmit={handleSubmit} className="split-form" noValidate>
      <fieldset>
        <legend>{t.legend}</legend>
        {choices.map(([value, label]) => (
          <label key={value} className="choice">
            <input
              type="radio"
              name={ids.name}
              checked={kind === value}
              onChange={() => {
                setKind(value);
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {kind === 'ranges' && (
        <label className="field">
          {t.rangesField}
          <input
            type="text"
            inputMode="numeric"
            placeholder="1-3, 4-8, 9-"
            value={ranges}
            aria-describedby={describedBy}
            aria-invalid={error !== ''}
            onChange={(event) => {
              setRanges(event.target.value);
            }}
          />
        </label>
      )}
      {kind === 'every' && (
        <label className="field">
          {t.sizeField}
          <input
            type="number"
            min={1}
            step={1}
            value={size}
            aria-describedby={describedBy}
            aria-invalid={error !== ''}
            onChange={(event) => {
              setSize(event.target.value);
            }}
          />
        </label>
      )}
      {error !== '' && (
        <p id={ids.error} className="field-error">
          {error}
        </p>
      )}
      {submitLabel !== undefined && (
        <button type="submit" className="outline-button" disabled={disabled}>
          {submitLabel}
        </button>
      )}
    </form>
  );
}
