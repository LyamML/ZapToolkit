import { useId, useState, type SyntheticEvent } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';

const messages = defineMessages({
  en: {
    label: 'Select by number',
    select: 'Select',
    hint: 'Handy for a long PDF: select, then “Keep only” or “Remove”.',
  },
  fr: {
    label: 'Sélectionner par numéros',
    select: 'Sélectionner',
    hint: 'Pratique pour un long PDF : sélectionne, puis « Garder seulement » ou « Retirer ».',
  },
});

interface PagePickerProps {
  /** Selects the typed pages; returns the error to show next to the field, if any. */
  readonly onSelect: (input: string) => string | undefined;
}

/**
 * "Select by number", above the pages of the new PDF (D-039): with a long PDF,
 * typing 12-40 is faster than clicking 29 pages.
 */
export function PagePicker({ onSelect }: PagePickerProps): React.JSX.Element {
  const t = useMessages(messages);
  const ids = { field: useId(), hint: useId(), error: useId() };
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError(onSelect(input) ?? '');
  }

  const describedBy = error === '' ? ids.hint : `${ids.error} ${ids.hint}`;

  return (
    <form className="page-picker" onSubmit={handleSubmit} noValidate>
      <label htmlFor={ids.field}>{t.label}</label>
      <span className="page-picker-row">
        <input
          id={ids.field}
          type="text"
          inputMode="numeric"
          placeholder="12-40, 45"
          value={input}
          aria-describedby={describedBy}
          aria-invalid={error !== ''}
          onChange={(event) => {
            setInput(event.target.value);
          }}
        />
        <button type="submit" className="dark-button">
          {t.select}
        </button>
        <span id={ids.hint} className="page-picker-hint">
          {t.hint}
        </span>
      </span>
      {error !== '' && (
        <p id={ids.error} className="field-error">
          {error}
        </p>
      )}
    </form>
  );
}
