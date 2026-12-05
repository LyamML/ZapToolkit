import type { ReactNode } from 'react';

import { Icon } from '../../ui/icons';
import { useModalDialog } from '../../ui/useModalDialog';
import type { Catalog } from '../catalog/Catalog';
import { ToolIcon } from '../home/ToolIcon';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import { Link } from '../router/Link';

const messages = defineMessages({
  en: {
    title: 'Tools',
    close: 'Close',
    tools: (count: number): string => (count === 1 ? ' tool' : ' tools'),
  },
  fr: {
    title: 'Outils',
    close: 'Fermer',
    tools: (count: number): string => (count === 1 ? ' outil' : ' outils'),
  },
});

interface ToolsSheetProps {
  readonly catalog: Catalog;
  readonly open: boolean;
  /** Escape, the close button, a click on the backdrop or a family chosen. */
  readonly onClose: () => void;
  /**
   * The bottom bar, drawn under the sheet inside the window so it stays visible and usable
   * above the backdrop (D-049). Absent on tool pages, which have their own bar.
   */
  readonly dock?: ReactNode;
}

/**
 * The families of tools in a sheet that rises from the bottom of a phone (D-049), opened
 * from "Tools". A modal window: the page behind is inert, Tab stays inside (sheet and
 * bottom bar), Escape closes it, and the focus goes back to the button unless the page
 * changed.
 */
export function ToolsSheet({
  catalog,
  open,
  onClose,
  dock,
}: ToolsSheetProps): React.JSX.Element | null {
  const t = useMessages(messages);
  const locale = useLocale();
  const dialog = useModalDialog({ open, onClose });

  if (!open) {
    return null;
  }
  return (
    <dialog ref={dialog} className="tools-sheet" aria-labelledby="tools-sheet-title">
      <div className="tools-sheet-body">
        <span className="tools-sheet-handle" aria-hidden="true" />
        <div className="tools-sheet-head">
          <h2 id="tools-sheet-title" className="display-title">
            {t.title}
          </h2>
          <button type="button" className="icon-button" aria-label={t.close} onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
        </div>
        <ul className="tools-sheet-cards">
          {catalog.categories.map((category) => {
            const count = category.tools.length;
            return (
              <li key={category.id}>
                <Link to={category.path} className="tools-sheet-card" onClick={onClose}>
                  <ToolIcon icon={category.icon} tint={category.tint} />
                  <span className="tools-sheet-name">{category.name[locale]}</span>
                  <span className="tools-sheet-count">
                    {count}
                    <span className="visually-hidden">{t.tools(count)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {dock}
    </dialog>
  );
}
