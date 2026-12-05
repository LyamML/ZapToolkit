import { useId, useState, type ReactNode, type SyntheticEvent } from 'react';

import type { PdfOrganizerSession } from './PdfOrganizerSession';

interface OptionsMenuProps {
  readonly session: PdfOrganizerSession;
  readonly hasSelection: boolean;
  /** Checks the typed pages; returns the error to show next to the field, if any. */
  readonly onSelectPages: (input: string) => string | undefined;
  readonly onClear: () => void;
  /** The split form, when it is not already on the page. */
  readonly split?: ReactNode;
}

/** The less frequent actions, behind "Plus d'options" (D-035). */
export function OptionsMenu({
  session,
  hasSelection,
  onSelectPages,
  onClear,
  split,
}: OptionsMenuProps): React.JSX.Element {
  const ids = { field: useId(), error: useId(), split: useId() };
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError(onSelectPages(input) ?? '');
  }

  return (
    <div className="options-menu">
      <section aria-label="Sélection" className="options-group">
        <h3>Sélection</h3>
        <form className="options-range" onSubmit={handleSubmit} noValidate>
          <label htmlFor={ids.field}>Sélectionner les pages</label>
          <span className="options-range-row">
            <input
              id={ids.field}
              type="text"
              inputMode="numeric"
              placeholder="1-3, 7"
              value={input}
              aria-describedby={error === '' ? undefined : ids.error}
              aria-invalid={error !== ''}
              onChange={(event) => {
                setInput(event.target.value);
              }}
            />
            <button type="submit" className="soft-button">
              Sélectionner
            </button>
          </span>
          {error !== '' && (
            <p id={ids.error} className="field-error">
              {error}
            </p>
          )}
        </form>
        <div className="options-buttons">
          <MenuButton
            onClick={() => {
              session.selectAll();
            }}
          >
            Tout sélectionner
          </MenuButton>
          <MenuButton
            disabled={!hasSelection}
            onClick={() => {
              session.clearSelection();
            }}
          >
            Tout désélectionner
          </MenuButton>
          <MenuButton
            disabled={!hasSelection}
            onClick={() => {
              session.keepSelected();
            }}
          >
            Garder la sélection
          </MenuButton>
          <MenuButton
            disabled={!hasSelection}
            onClick={() => {
              session.removeSelected();
            }}
          >
            Retirer la sélection
          </MenuButton>
        </div>
      </section>

      <section aria-label="Toutes les pages" className="options-group">
        <h3>Toutes les pages</h3>
        <div className="options-buttons">
          <MenuButton
            onClick={() => {
              session.reverse();
            }}
          >
            Inverser l’ordre
          </MenuButton>
          <MenuButton
            onClick={() => {
              session.keepOdd();
            }}
          >
            Garder les pages impaires
          </MenuButton>
          <MenuButton
            onClick={() => {
              session.keepEven();
            }}
          >
            Garder les pages paires
          </MenuButton>
          <MenuButton onClick={onClear}>Tout vider</MenuButton>
        </div>
      </section>

      {split !== undefined && (
        <section aria-labelledby={ids.split} className="options-group">
          <h3 id={ids.split}>Découper en plusieurs fichiers</h3>
          {split}
        </section>
      )}
    </div>
  );
}

function MenuButton({
  children,
  onClick,
  disabled = false,
}: {
  readonly children: ReactNode;
  readonly onClick: () => void;
  readonly disabled?: boolean;
}): React.JSX.Element {
  return (
    <button type="button" className="soft-button" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
