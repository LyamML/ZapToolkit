import { useId, useState, type SyntheticEvent } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';

const messages = defineMessages({
  en: { label: 'Select by number', select: 'Select', hint: 'Handy for a long PDF.' },
  fr: {
    label: 'Sélectionner par numéros',
    select: 'Sélectionner',
    hint: 'Pratique pour un long PDF.',
  },
});

interface PagePickerProps {
  /** Selects the typed pages; returns the error to show next to the field, if any. */
  readonly onSelect: (input: string) => string | undefined;
}

/** "Select by number" (D-039, D-045): with a long PDF, typing 12-40 beats 29 clicks. */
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
    <form className="pick" onSubmit={handleSubmit} noValidate>
      <label htmlFor={ids.field}>{t.label}</label>
      <span className="pick-row">
        <input
          id={ids.field}
          type="text"
          inputMode="numeric"
          placeholder="1-3, 8"
          value={input}
          aria-describedby={describedBy}
          aria-invalid={error !== ''}
          onChange={(event) => {
            setInput(event.target.value);
          }}
        />
        <button type="submit" className="btn btn-ghost btn-small">
          {t.select}
        </button>
      </span>
      {error !== '' && (
        <p id={ids.error} className="field-error">
          {error}
        </p>
      )}
      <p id={ids.hint} className="pick-hint">
        {t.hint}
      </p>
    </form>
  );
}
