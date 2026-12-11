import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { Icon, type IconName } from '../../ui/icons';

export interface MenuEntry {
  readonly key: string;
  readonly label: string;
  /** Small text on the right: the file name, "Excel". */
  readonly hint?: string;
  readonly icon?: IconName;
  readonly onSelect: () => void;
}

interface SaveMenuProps {
  readonly label: string;
  readonly entries: readonly MenuEntry[];
  readonly disabled: boolean;
  readonly className: string;
  /** The menu opens above its button (the bottom bar of a phone). */
  readonly above?: boolean;
  readonly icon?: IconName;
}

/**
 * The "Save" menu (spec 2.8): never a direct download, always the same short list. Arrows,
 * Home and End move inside; Escape or Tab close it and give the focus back to the button.
 */
export function SaveMenu({
  label,
  entries,
  disabled,
  className,
  above = false,
  icon = 'download',
}: SaveMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    function onPointer(event: PointerEvent): void {
      if (!(event.target instanceof Node) || !root.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  function close(): void {
    setOpen(false);
    button.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!open) return;
    const items = [...(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const index = items.findIndex((item) => item === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      items[target]?.focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
    }
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keys bubble from the menu items
    <div ref={root} className={`data-menu-wrap${above ? ' is-above' : ''}`} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className={className}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        <Icon name={icon} size={18} />
        <span className="json-bar-text">{label}</span>
        <Icon name={above ? 'chevron-up' : 'chevron-down'} size={16} />
      </button>
      {open && (
        <div id={menuId} className="data-menu" role="menu" aria-label={label}>
          {entries.map((entry, position) => (
            <button
              key={entry.key}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={position === 0 ? 'is-current' : undefined}
              onClick={() => {
                setOpen(false);
                button.current?.focus();
                entry.onSelect();
              }}
            >
              {entry.icon !== undefined && <Icon name={entry.icon} size={18} />}
              {entry.label}
              {entry.hint !== undefined && <small>{entry.hint}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
