import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Icon } from '../../ui/icons';

export type MenuItem =
  | {
      readonly kind: 'action';
      readonly key: string;
      readonly label: string;
      readonly hint?: string | undefined;
      /** The hint as read aloud, when its signs (`;`, `·`) would be skipped. */
      readonly hintLabel?: string | undefined;
      readonly onSelect: () => void;
    }
  | {
      readonly kind: 'check';
      readonly key: string;
      readonly label: string;
      readonly hint?: string | undefined;
      readonly checked: boolean;
      readonly disabled?: boolean;
      readonly onToggle: (checked: boolean) => void;
    }
  | { readonly kind: 'separator'; readonly key: string };

interface MenuButtonProps {
  readonly label: string;
  readonly items: readonly MenuItem[];
  readonly className: string;
  readonly children: ReactNode;
  /** The menu opens above its button (the bottom bar of a phone). */
  readonly above?: boolean;
  /** The name of the button when it shows an icon only. */
  readonly buttonLabel?: string;
  readonly onOpen?: () => void;
}

/**
 * A button with its menu (« Enregistrer ▾ », a filter's pill). Arrows, Home and End move
 * inside; Escape or Tab close it and give the focus back. A check item keeps the menu open.
 */
export function MenuButton({
  label,
  items,
  className,
  children,
  above = false,
  buttonLabel,
  onOpen,
}: MenuButtonProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    root.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
    function onPointer(event: PointerEvent): void {
      if (!(event.target instanceof Node) || !root.current?.contains(event.target)) setOpen(false);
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
    const entries = [
      ...(root.current?.querySelectorAll<HTMLElement>(
        '[role^="menuitem"]:not([aria-disabled="true"])',
      ) ?? []),
    ];
    const index = entries.findIndex((entry) => entry === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: (index + 1) % entries.length,
      ArrowUp: (index - 1 + entries.length) % entries.length,
      Home: 0,
      End: entries.length - 1,
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      entries[target]?.focus();
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close();
    }
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keys bubble from the items
    <div ref={root} className={`data-menu-wrap${above ? ' is-above' : ''}`} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={buttonLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen((current) => !current);
        }}
      >
        {children}
      </button>
      {open && (
        <div id={menuId} className="data-menu csv-menu" role="menu" aria-label={label}>
          {items.map((item) => {
            if (item.kind === 'separator') return <hr key={item.key} />;
            if (item.kind === 'check') {
              return (
                <button
                  key={item.key}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={item.checked}
                  aria-disabled={item.disabled === true}
                  aria-label={item.hint === undefined ? undefined : `${item.label}, ${item.hint}`}
                  tabIndex={-1}
                  className="csv-menu-check"
                  onClick={() => {
                    if (item.disabled !== true) item.onToggle(!item.checked);
                  }}
                >
                  <span className={`csv-box${item.checked ? ' is-on' : ''}`} aria-hidden="true">
                    {item.checked && <Icon name="check" size={14} />}
                  </span>
                  {item.label}
                  {item.hint !== undefined && <small>{item.hint}</small>}
                </button>
              );
            }
            return (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-label={
                  item.hint === undefined
                    ? undefined
                    : `${item.label}, ${item.hintLabel ?? item.hint.replaceAll(' · ', ', ')}`
                }
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                <span className="csv-menu-label">{item.label}</span>
                {item.hint !== undefined && <small>{item.hint}</small>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
