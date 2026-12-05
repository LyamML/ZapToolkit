import { useId, useState, type SyntheticEvent } from 'react';

interface PagePickerProps {
  /** Selects the typed pages; returns the error to show next to the field, if any. */
  readonly onSelect: (input: string) => string | undefined;
}

/**
 * "Sélectionner par numéros", above the pages of the new PDF (D-039): with a long PDF,
 * typing 12-40 is faster than clicking 29 pages.
 */
export function PagePicker({ onSelect }: PagePickerProps): React.JSX.Element {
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
      <label htmlFor={ids.field}>Sélectionner par numéros</label>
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
          Sélectionner
        </button>
        <span id={ids.hint} className="page-picker-hint">
          Pratique pour un long PDF : sélectionne, puis « Garder seulement » ou « Retirer ».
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
