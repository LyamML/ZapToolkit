import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';
import { Icon, type IconName } from '../../ui/icons';

const messages = defineMessages({
  en: {
    title: (page: number) => `Actions for page ${String(page)}`,
    rotateLeft: 'Rotate left',
    rotateRight: 'Rotate right',
    duplicate: 'Duplicate',
    blankAfter: 'Blank page after',
    toStart: 'Move to the start',
    toEnd: 'Move to the end',
    remove: 'Remove',
    shift: 'Shift',
    del: 'Del',
  },
  fr: {
    title: (page: number) => `Actions de la page ${String(page)}`,
    rotateLeft: 'Pivoter à gauche',
    rotateRight: 'Pivoter à droite',
    duplicate: 'Dupliquer',
    blankAfter: 'Page blanche après',
    toStart: 'Mettre au début',
    toEnd: 'Mettre à la fin',
    remove: 'Retirer',
    shift: 'Maj',
    del: 'Suppr',
  },
});

export type PageAction =
  'rotate-left' | 'rotate-right' | 'duplicate' | 'blank-after' | 'to-start' | 'to-end' | 'remove';

interface PageMenuProps {
  /** Page number shown to the user (1 for the first page). */
  readonly page: number;
  /** Where the menu opens, in window coordinates. */
  readonly at: { readonly x: number; readonly y: number };
  readonly onAction: (action: PageAction) => void;
  /** Closed without an action: `restoreFocus` is false when the focus already went elsewhere. */
  readonly onClose: (restoreFocus: boolean) => void;
}

interface Item {
  readonly action: PageAction;
  readonly icon: IconName;
  readonly label: string;
  /** Shown on the right, and given to assistive technology with `aria-keyshortcuts`. */
  readonly keys?: { readonly shown: string; readonly aria: string };
  readonly danger?: boolean;
  /** A line before the item. */
  readonly separated?: boolean;
}

/**
 * The menu of one page (D-045): right click, the ⋯ button or the Menu key. It acts on that
 * page alone. Arrows, Home and End move inside; Escape or Tab close it; a click elsewhere too.
 */
export function PageMenu({ page, at, onAction, onClose }: PageMenuProps): React.JSX.Element {
  const t = useMessages(messages);
  const menu = useRef<HTMLDivElement>(null);
  const items: Item[] = [
    {
      action: 'rotate-left',
      icon: 'rotate-left',
      label: t.rotateLeft,
      keys: { shown: `${t.shift} R`, aria: 'Shift+R' },
    },
    {
      action: 'rotate-right',
      icon: 'rotate',
      label: t.rotateRight,
      keys: { shown: 'R', aria: 'R' },
    },
    {
      action: 'duplicate',
      icon: 'copy',
      label: t.duplicate,
      keys: { shown: 'Ctrl D', aria: 'Control+D' },
    },
    { action: 'blank-after', icon: 'file-plus', label: t.blankAfter },
    { action: 'to-start', icon: 'to-start', label: t.toStart, separated: true },
    { action: 'to-end', icon: 'to-end', label: t.toEnd },
    {
      action: 'remove',
      icon: 'trash',
      label: t.remove,
      keys: { shown: t.del, aria: 'Delete' },
      danger: true,
      separated: true,
    },
  ];

  // Keep the menu inside the window, then give the focus to its first item.
  useLayoutEffect(() => {
    const element = menu.current;
    if (element === null) {
      return;
    }
    const box = element.getBoundingClientRect();
    element.style.left = `${String(Math.max(8, Math.min(at.x, window.innerWidth - box.width - 8)))}px`;
    element.style.top = `${String(Math.max(8, Math.min(at.y, window.innerHeight - box.height - 8)))}px`;
    element.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [at]);

  // A click outside, a scroll or a resize closes it: the menu would no longer sit by its page.
  useEffect(() => {
    function handlePointer(event: PointerEvent): void {
      if (!(event.target instanceof Node) || !menu.current?.contains(event.target)) {
        onClose(false);
      }
    }
    function handleMove(): void {
      onClose(false);
    }
    document.addEventListener('pointerdown', handlePointer);
    window.addEventListener('resize', handleMove);
    window.addEventListener('scroll', handleMove, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      window.removeEventListener('resize', handleMove);
      window.removeEventListener('scroll', handleMove, true);
    };
  }, [onClose]);

  function handleKey(event: KeyboardEvent<HTMLDivElement>): void {
    const buttons = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const index = buttons.findIndex((button) => button === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: (index + 1) % buttons.length,
      ArrowUp: (index - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      buttons[target]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      onClose(true);
    }
  }

  return (
    <div
      ref={menu}
      className="page-menu"
      role="menu"
      // The focus goes to its items; the menu itself is focusable from code only.
      tabIndex={-1}
      aria-label={t.title(page)}
      style={{ left: at.x, top: at.y }}
      onKeyDown={handleKey}
    >
      {items.map((item) => (
        <MenuItem key={item.action} item={item} onAction={onAction} />
      ))}
    </div>
  );
}

function MenuItem({
  item,
  onAction,
}: {
  readonly item: Item;
  readonly onAction: (action: PageAction) => void;
}): React.JSX.Element {
  return (
    <>
      {item.separated === true && <span className="page-menu-sep" role="separator" />}
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className={item.danger === true ? 'is-danger' : undefined}
        aria-keyshortcuts={item.keys?.aria}
        onClick={() => {
          onAction(item.action);
        }}
      >
        <Icon name={item.icon} size={18} />
        {item.label}
        {item.keys !== undefined && (
          <span className="kbd" aria-hidden="true">
            {item.keys.shown}
          </span>
        )}
      </button>
    </>
  );
}
