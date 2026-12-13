import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { UnitCatalog, type CategoryId } from '../../engines/units/UnitCatalog';
import { Icon } from '../../ui/icons';
import { CategoryIcon } from './CategoryIcon';

interface CategoryMenuProps {
  readonly current: CategoryId;
  readonly label: string;
  /** Name of the button: « Catégorie : Longueur ». */
  readonly buttonLabel: string;
  readonly onSelect: (category: CategoryId) => void;
}

/** Columns of the grid: the arrows up and down jump a row (shell.css: 3 on a phone). */
const COLUMNS = 3;

const MOVES: Readonly<Record<string, (index: number, count: number) => number>> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  ArrowDown: (index, count) => Math.min(index + COLUMNS, count - 1),
  ArrowUp: (index) => Math.max(index - COLUMNS, 0),
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/**
 * Variant B of the category choice, used on a phone (D-069 § 1): a button with the icon and
 * name of the category opens a grid of the twelve. WAI-ARIA menu of radio items: arrows,
 * Home and End move, Enter or Space choose, Escape and Tab close; the focus goes back to the
 * button.
 */
export function CategoryMenu({
  current,
  label,
  buttonLabel,
  onSelect,
}: CategoryMenuProps): React.JSX.Element {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const categories = UnitCatalog.categories;
  const chosen = UnitCatalog.category(current);

  function item(index: number): HTMLElement | null | undefined {
    return menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]')[index];
  }

  function close(focusButton: boolean): void {
    setOpen(false);
    if (focusButton) button.current?.focus();
  }

  // Open: the chosen category takes the focus; a press outside closes the menu.
  useEffect(() => {
    if (!open) return undefined;
    item(categories.findIndex((category) => category.id === current))?.focus();
    function outside(event: PointerEvent): void {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
    };
    // Only when the menu opens: the focus must not jump while the user moves in it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onMenuKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === 'Tab') {
      close(false);
      return;
    }
    const move = MOVES[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const items = Array.from(
      menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [],
    );
    const index = items.findIndex((element) => element === document.activeElement);
    items[move(Math.max(index, 0), items.length)]?.focus();
  }

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  }

  return (
    <div className="unit-menu">
      <button
        type="button"
        className="unit-menu-button"
        ref={button}
        aria-label={buttonLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((now) => !now);
        }}
        onKeyDown={onButtonKey}
      >
        <span className="unit-menu-icon">
          <CategoryIcon category={current} size={18} />
        </span>
        <span className="unit-menu-name">{chosen.name[locale]}</span>
        <Icon name="chevron-down" size={18} />
      </button>
      {open ? (
        <div className="unit-menu-panel" role="menu" id={menuId} aria-label={label} ref={menu}>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              role="menuitemradio"
              className="unit-menu-item"
              aria-checked={category.id === current}
              tabIndex={-1}
              onKeyDown={onMenuKey}
              onClick={() => {
                if (category.id !== current) onSelect(category.id);
                close(true);
              }}
            >
              <CategoryIcon category={category.id} size={22} />
              {category.name[locale]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
