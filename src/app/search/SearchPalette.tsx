import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { Icon } from '../../ui/icons';
import { Catalog } from '../catalog/Catalog';
import { ToolSearch } from '../catalog/ToolSearch';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';

const messages = defineMessages({
  en: {
    title: 'Search for a tool',
    placeholder: 'Search for a tool or a format',
    escape: 'Esc',
    close: 'Close (Esc)',
    hint: 'A tool name, a format, an action…',
    tools: 'Tools',
    found: (count: number) => `${String(count)} ${count === 1 ? 'tool' : 'tools'}`,
    nothing: (query: string) => `No tool matches “${query}”.`,
    soon: 'coming soon',
    enter: 'Enter',
    choose: 'choose',
    open: 'open',
    closeHint: 'close',
  },
  fr: {
    title: 'Chercher un outil',
    placeholder: 'Chercher un outil ou un format',
    escape: 'Échap',
    close: 'Fermer (Échap)',
    hint: 'Un nom d’outil, un format, une action…',
    tools: 'Outils',
    found: (count: number) => `${String(count)} ${count === 1 ? 'outil' : 'outils'}`,
    nothing: (query: string) => `Aucun outil ne correspond à « ${query} ».`,
    soon: 'bientôt',
    enter: 'Entrée',
    choose: 'choisir',
    open: 'ouvrir',
    closeHint: 'fermer',
  },
});

interface SearchPaletteProps {
  readonly catalog: Catalog;
  readonly open: boolean;
  /** Text typed in the header before the palette opened. */
  readonly initialQuery: string;
  readonly onClose: () => void;
  /** Called with the address of the chosen tool. */
  readonly onOpenTool: (path: string) => void;
}

/**
 * Tool search in a modal window (D-033), opened from the header field or with Ctrl K.
 * A combobox drives a listbox: the arrows move the active option, Enter opens it, Escape
 * closes. Tools not built yet are listed but cannot be opened.
 */
export function SearchPalette({
  catalog,
  open,
  initialQuery,
  onClose,
  onOpenTool,
}: SearchPaletteProps): React.JSX.Element | null {
  const t = useMessages(messages);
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
    element.addEventListener('click', handleClick);
    element.addEventListener('keydown', keepFocusInside);
    return () => {
      element.removeEventListener('click', handleClick);
      element.removeEventListener('keydown', keepFocusInside);
    };
  }, [open, onClose]);

  useEffect(() => {
    const element = dialog.current;
    if (open && element !== null && !element.open) {
      element.showModal();
      // Browsers focus the first field on their own; jsdom does not.
      element.querySelector('input')?.focus();
    }
  }, [open]);

  if (!open) {
    return null;
  }
  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label={t.title}
      onCancel={(event) => {
        // Escape: the parent decides, so the window and its state close together.
        event.preventDefault();
        onClose();
      }}
    >
      <PaletteContent
        catalog={catalog}
        initialQuery={initialQuery}
        onClose={onClose}
        onOpenTool={onOpenTool}
      />
    </dialog>
  );
}

/**
 * Tab from the last control goes back to the first, Shift Tab from the first to the last.
 * A modal dialog makes the page inert, but Chrome still lets Tab leave for its own toolbar.
 */
function keepFocusInside(this: HTMLDialogElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') {
    return;
  }
  const controls = this.querySelectorAll<HTMLElement>('input, button');
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (first === undefined || last === undefined) {
    return;
  }
  const edge = event.shiftKey ? first : last;
  if (document.activeElement === edge) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

function PaletteContent({
  catalog,
  initialQuery,
  onClose,
  onOpenTool,
}: Omit<SearchPaletteProps, 'open'>): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const search = useMemo(() => new ToolSearch(catalog), [catalog]);
  const [query, setQuery] = useState(initialQuery);
  const results = useMemo(() => search.find(query), [search, query]);
  const [active, setActive] = useState(0);
  const ids = useId();
  const listId = `${ids}-results`;
  const optionId = (index: number): string => `${ids}-option-${String(index)}`;
  const blank = query.trim() === '';
  const hasResults = results.length > 0;

  function changeQuery(value: string): void {
    setQuery(value);
    setActive(0);
  }

  function openAt(index: number): void {
    const tool = results[index]?.tool;
    if (tool !== undefined && Catalog.isAvailable(tool)) {
      onOpenTool(tool.path);
    }
  }

  function handleKey(event: React.KeyboardEvent<HTMLInputElement>): void {
    const count = results.length;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        if (count > 0) {
          const step = event.key === 'ArrowDown' ? 1 : -1;
          setActive((active + step + count) % count);
        }
        break;
      case 'Enter':
        event.preventDefault();
        openAt(active);
        break;
      case 'Escape':
        event.preventDefault();
        onClose();
        break;
    }
  }

  // Keep the active option in view while moving through a long list.
  useEffect(() => {
    document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  });

  let announcement = '';
  if (!blank) {
    announcement = hasResults ? t.found(results.length) : t.nothing(query.trim());
  }

  return (
    <div className="palette-box">
      <div className="palette-field">
        <Icon name="search" size={22} />
        <input
          role="combobox"
          aria-label={t.title}
          aria-autocomplete="list"
          aria-expanded={hasResults}
          aria-controls={listId}
          aria-activedescendant={hasResults ? optionId(active) : undefined}
          placeholder={t.placeholder}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            changeQuery(event.target.value);
          }}
          onKeyDown={handleKey}
        />
        <button type="button" className="kbd palette-close" onClick={onClose}>
          <span aria-hidden="true">{t.escape}</span>
          <span className="visually-hidden">{t.close}</span>
        </button>
      </div>
      <div className="palette-body">
        {blank && <p className="palette-hint">{t.hint}</p>}
        {hasResults && (
          <>
            <p className="palette-section" id={`${listId}-label`}>
              {t.tools}
            </p>
            <div id={listId} role="listbox" aria-labelledby={`${listId}-label`}>
              {results.map(({ tool, category }, index) => {
                const available = Catalog.isAvailable(tool);
                const isActive = index === active;
                return (
                  // Options are reached from the field (aria-activedescendant), not by Tab.
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
                  <div
                    key={tool.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={isActive}
                    aria-disabled={available ? undefined : true}
                    className={`palette-option${isActive ? ' is-active' : ''}${available ? '' : ' is-soon'}`}
                    onMouseDown={(event) => {
                      // Keep the focus in the field.
                      event.preventDefault();
                    }}
                    onMouseMove={() => {
                      if (!isActive) {
                        setActive(index);
                      }
                    }}
                    onClick={() => {
                      openAt(index);
                    }}
                  >
                    <span className="palette-option-name">
                      <strong>{tool.name[locale]}</strong>
                      {!available && <span className="palette-option-soon">{t.soon}</span>}
                    </span>
                    <span className="palette-option-family">{category.name[locale]}</span>
                    {isActive && available && (
                      <span className="kbd" aria-hidden="true">
                        {t.enter}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
        <p role="status" className={hasResults ? 'visually-hidden' : 'palette-empty'}>
          {announcement}
        </p>
      </div>
      <div className="palette-foot" aria-hidden="true">
        <span>
          <span className="kbd">↑</span> <span className="kbd">↓</span> {t.choose}
        </span>
        <span>
          <span className="kbd">{t.enter}</span> {t.open}
        </span>
        <span>
          <span className="kbd">{t.escape}</span> {t.closeHint}
        </span>
      </div>
    </div>
  );
}
