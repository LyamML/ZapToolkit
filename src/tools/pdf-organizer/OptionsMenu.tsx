import type { ReactNode } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';
import type { PdfOrganizerSession } from './PdfOrganizerSession';

const messages = defineMessages({
  en: {
    selection: 'Selection',
    selectAll: 'Select all',
    deselectAll: 'Deselect all',
    allPages: 'All pages',
    reverse: 'Reverse the order',
    keepOdd: 'Keep odd pages',
    keepEven: 'Keep even pages',
    clearPages: 'Empty the new PDF',
  },
  fr: {
    selection: 'Sélection',
    selectAll: 'Tout sélectionner',
    deselectAll: 'Tout désélectionner',
    allPages: 'Toutes les pages',
    reverse: 'Inverser l’ordre',
    keepOdd: 'Garder les pages impaires',
    keepEven: 'Garder les pages paires',
    clearPages: 'Vider le nouveau PDF',
  },
});

interface OptionsMenuProps {
  readonly session: PdfOrganizerSession;
  readonly hasSelection: boolean;
  readonly hasPages: boolean;
}

/**
 * The less frequent actions, behind "More options" (D-038). Selecting by number, keeping
 * or removing a selection and splitting are on the page itself (D-039).
 */
export function OptionsMenu({
  session,
  hasSelection,
  hasPages,
}: OptionsMenuProps): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <div className="options-menu">
      <section aria-label={t.selection} className="options-group">
        <h3>{t.selection}</h3>
        <div className="options-buttons">
          <MenuButton
            onClick={() => {
              session.selectAll();
            }}
          >
            {t.selectAll}
          </MenuButton>
          <MenuButton
            disabled={!hasSelection}
            onClick={() => {
              session.clearSelection();
            }}
          >
            {t.deselectAll}
          </MenuButton>
        </div>
      </section>

      <section aria-label={t.allPages} className="options-group">
        <h3>{t.allPages}</h3>
        <div className="options-buttons">
          <MenuButton
            onClick={() => {
              session.reverse();
            }}
          >
            {t.reverse}
          </MenuButton>
          <MenuButton
            onClick={() => {
              session.keepOdd();
            }}
          >
            {t.keepOdd}
          </MenuButton>
          <MenuButton
            onClick={() => {
              session.keepEven();
            }}
          >
            {t.keepEven}
          </MenuButton>
          <MenuButton
            disabled={!hasPages}
            onClick={() => {
              session.clearPages();
            }}
          >
            {t.clearPages}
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
