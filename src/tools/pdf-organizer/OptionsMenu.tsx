import type { ReactNode } from 'react';

import type { PdfOrganizerSession } from './PdfOrganizerSession';

interface OptionsMenuProps {
  readonly session: PdfOrganizerSession;
  readonly hasSelection: boolean;
  readonly hasPages: boolean;
}

/**
 * The less frequent actions, behind "Plus d'options" (D-038). Selecting by number, keeping
 * or removing a selection and splitting are on the page itself (D-039).
 */
export function OptionsMenu({
  session,
  hasSelection,
  hasPages,
}: OptionsMenuProps): React.JSX.Element {
  return (
    <div className="options-menu">
      <section aria-label="Sélection" className="options-group">
        <h3>Sélection</h3>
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
          <MenuButton
            disabled={!hasPages}
            onClick={() => {
              session.clearPages();
            }}
          >
            Vider le nouveau PDF
          </MenuButton>
        </div>
      </section>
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
