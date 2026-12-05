import { useEffect, useRef } from 'react';

import { Icon } from '../../ui/icons';
import { keepFocusInside } from '../../ui/keepFocusInside';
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
  /** Escape, the close button or a click on the backdrop. */
  readonly onClose: () => void;
  /** A family was chosen: its page takes the focus, nothing to give back. */
  readonly onLeave: () => void;
}

/**
 * The families of tools in a sheet that rises from the bottom of a phone (D-049), opened
 * from "Tools" in the bottom bar. A modal window: the page behind is inert, Tab stays
 * inside, Escape closes it.
 */
export function ToolsSheet({
  catalog,
  open,
  onClose,
  onLeave,
}: ToolsSheetProps): React.JSX.Element | null {
  const t = useMessages(messages);
  const locale = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);

  // A click on the dialog itself, not on its content, lands on the backdrop: close.
  // Tab stays inside the window.
  useEffect(() => {
    const element = dialog.current;
    if (element === null) {
      return undefined;
    }
    function handleClick(event: MouseEvent): void {
      if (event.target === element) {
        onClose();
      }
    }
    // Some browsers (and jsdom) do not turn Escape into `cancel` every time.
    function handleEscape(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    element.addEventListener('click', handleClick);
    element.addEventListener('keydown', keepFocusInside);
    element.addEventListener('keydown', handleEscape);
    return () => {
      element.removeEventListener('click', handleClick);
      element.removeEventListener('keydown', keepFocusInside);
      element.removeEventListener('keydown', handleEscape);
    };
  }, [open, onClose]);

  useEffect(() => {
    const element = dialog.current;
    if (open && element !== null && !element.open) {
      element.showModal();
      // Browsers focus the first control on their own; jsdom does not.
      element.querySelector<HTMLElement>('button')?.focus();
    }
  }, [open]);

  if (!open) {
    return null;
  }
  return (
    <dialog
      ref={dialog}
      className="tools-sheet"
      aria-labelledby="tools-sheet-title"
      onCancel={(event) => {
        // Escape: the parent decides, so the window and its state close together.
        event.preventDefault();
        onClose();
      }}
    >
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
              <Link to={category.path} className="tools-sheet-card" onClick={onLeave}>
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
    </dialog>
  );
}
