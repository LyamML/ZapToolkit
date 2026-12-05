import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { defineMessages } from '../../app/i18n/translations';
import type { PageRef } from '../../engines/pdf/PageRef';
import type { PageSelection } from '../../engines/pdf/PageSelection';
import type { PageSequence } from '../../engines/pdf/PageSequence';
import { Icon } from '../../ui/icons';
import type { DragControl } from './dragging';
import { sourceLetter, tintOf, type FileTint } from './format';
import { PageMenu, type PageAction } from './PageMenu';
import { PageThumbnail } from './PageThumbnail';
import type { PdfOrganizerSession, PlannedPart, SourceInfo } from './PdfOrganizerSession';
import type { ThumbnailRenderer } from './thumbnails';
import type { Zoom } from './OrganizerToolbar';

const NBSP = String.fromCharCode(0xa0);

const messages = defineMessages({
  en: {
    pages:
      'Pages of the new PDF. Arrows to move around, Space to select, Alt + arrows to move, Menu key for the actions of a page.',
    empty: 'The new PDF is empty.',
    sheet: (page: number, origin: string) => `Page ${String(page)}: ${origin}`,
    fromFile: (page: number, file: string) => `page ${String(page)} of ${file}`,
    blank: 'blank page',
    blankCaption: 'Blank page',
    caption: (file: string, page: number) => `${file} · p.${NBSP}${String(page)}`,
    turned: (degrees: number) => `, rotated ${String(degrees)}°`,
    actions: (page: number) => `Actions for page ${String(page)}`,
    part: (index: number) => `Part ${String(index)}`,
    partPages: (first: number, last: number) =>
      first === last ? `page ${String(first)}` : `pages ${String(first)} to ${String(last)}`,
    cutBefore: (page: number) => `Cut before page ${String(page)}`,
    removeCut: 'Remove this cut',
  },
  fr: {
    pages:
      'Pages du nouveau PDF. Flèches pour se déplacer, Espace pour choisir, Alt + flèches pour déplacer, touche Menu pour les actions d’une page.',
    empty: 'Le nouveau PDF est vide.',
    sheet: (page: number, origin: string) => `Page ${String(page)}${NBSP}: ${origin}`,
    fromFile: (page: number, file: string) => `page ${String(page)} de ${file}`,
    blank: 'page blanche',
    blankCaption: 'Page blanche',
    caption: (file: string, page: number) => `${file} · p.${NBSP}${String(page)}`,
    turned: (degrees: number) => `, pivotée de ${String(degrees)}°`,
    actions: (page: number) => `Actions de la page ${String(page)}`,
    part: (index: number) => `Partie ${String(index)}`,
    partPages: (first: number, last: number) =>
      first === last ? `page ${String(first)}` : `pages ${String(first)} à ${String(last)}`,
    cutBefore: (page: number) => `Couper avant la page ${String(page)}`,
    removeCut: 'Retirer cette coupe',
  },
});

type Messages = (typeof messages)['en'];

interface PageGridProps {
  readonly session: PdfOrganizerSession;
  readonly sources: readonly SourceInfo[];
  readonly sequence: PageSequence;
  readonly selection: PageSelection;
  readonly thumbnails: ThumbnailRenderer;
  readonly drag: DragControl;
  readonly zoom: Zoom;
  /** The parts of the split, when they follow each other: drawn on the pages (A15). */
  readonly parts: readonly PlannedPart[] | undefined;
  /** Whether pages can be cut by hand: the split is on, and its parts follow each other. */
  readonly cutting: boolean;
  /** Cuts before the page at `position`, or takes that cut away. */
  readonly onCut: (position: number) => void;
  /** Runs a change that removes pages, so that it can be reported. */
  readonly removing: (change: () => void) => void;
}

/** Where a dragged page would land: before or after the page at `position`. */
interface DropTarget {
  readonly position: number;
  readonly after: boolean;
}

interface OpenMenu {
  readonly key: string;
  readonly at: { readonly x: number; readonly y: number };
}

/**
 * The new PDF (D-045): one grid of large thumbnails, a list with several choices for
 * assistive technology. One tab stop: the arrows move the focus from page to page.
 */
export function PageGrid(props: PageGridProps): React.JSX.Element {
  const { session, sources, sequence, selection, drag } = props;
  const locale = useLocale();
  const t = messages[locale];
  const list = useRef<HTMLDivElement>(null);
  /** The focused page, and its position: the focus stays in place when that page goes away. */
  const [active, setActive] = useState<{
    readonly key: string | undefined;
    readonly index: number;
  }>({ key: undefined, index: 0 });
  const focusPending = useRef(false);
  const anchor = useRef<number | undefined>(undefined);
  const [dropAt, setDropAt] = useState<DropTarget | undefined>(undefined);
  const [menu, setMenu] = useState<OpenMenu | undefined>(undefined);

  const keys = sequence.pages.map((page) => page.key);
  const activeIndex =
    active.key !== undefined && keys.includes(active.key)
      ? keys.indexOf(active.key)
      : Math.min(active.index, Math.max(0, keys.length - 1));

  function setActiveKey(key: string | undefined): void {
    setActive({ key, index: key === undefined ? activeIndex : keys.indexOf(key) });
  }

  // After a change made with the keyboard or the menu, the focus follows its page.
  useLayoutEffect(() => {
    if (!focusPending.current) {
      return;
    }
    focusPending.current = false;
    const key = keys[activeIndex];
    const options = [...(list.current?.querySelectorAll<HTMLElement>('[data-key]') ?? [])];
    const target =
      key === undefined
        ? document.querySelector<HTMLElement>('.pg-empty')
        : options.find((option) => option.dataset['key'] === key);
    target?.focus();
  });

  function focusPage(key: string | undefined): void {
    setActiveKey(key);
    focusPending.current = true;
  }

  /** Runs an action on the selection if the page is in it, on the page alone otherwise. */
  function act(position: number, action: PageAction, alone: boolean): void {
    const onSelection = !alone && selection.has(position);
    const key = keys[position];
    switch (action) {
      case 'rotate-left':
      case 'rotate-right': {
        const turn = action === 'rotate-left' ? -1 : 1;
        if (onSelection) session.rotateSelected(turn);
        else session.rotatePage(position, turn);
        break;
      }
      case 'duplicate':
        if (onSelection) session.duplicateSelected();
        else session.duplicatePage(position);
        break;
      case 'blank-after':
        session.insertBlankAfter(position);
        focusPage(session.getState().sequence.at(position + 1)?.key);
        return;
      case 'to-start':
        if (onSelection) session.moveSelectedToStart();
        else session.movePageToStart(position);
        break;
      case 'to-end':
        if (onSelection) session.moveSelectedToEnd();
        else session.movePageToEnd(position);
        break;
      case 'remove':
        props.removing(() => {
          if (onSelection) session.removeSelected();
          else session.removePage(position);
        });
        break;
    }
    focusPage(key);
  }

  function openMenu(position: number, at: OpenMenu['at']): void {
    const key = keys[position];
    if (key !== undefined) {
      setActiveKey(key);
      setMenu({ key, at });
    }
  }

  const closeMenu = useCallback((restoreFocus: boolean) => {
    setMenu(undefined);
    if (restoreFocus) {
      focusPending.current = true;
    }
  }, []);

  function handleKey(event: KeyboardEvent<HTMLDivElement>, position: number): void {
    const key = event.key;
    const ctrl = event.ctrlKey || event.metaKey;
    if (event.altKey && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      event.preventDefault();
      moveWithArrows(position, key === 'ArrowLeft' ? -1 : 1);
    } else if (key === 'ContextMenu' || (event.shiftKey && key === 'F10')) {
      event.preventDefault();
      const box = event.currentTarget.getBoundingClientRect();
      openMenu(position, { x: box.left + 16, y: box.top + 32 });
    } else if (ctrl && key.toLowerCase() === 'a') {
      event.preventDefault();
      session.selectAll();
    } else if (ctrl && key.toLowerCase() === 'd') {
      event.preventDefault();
      act(position, 'duplicate', false);
    } else if (ctrl || event.altKey) {
      return;
    } else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      session.toggle(position);
      anchor.current = position;
    } else if (key === 'Escape' && !selection.isEmpty) {
      event.preventDefault();
      session.clearSelection();
    } else if (key === 'Delete' || key === 'Backspace') {
      event.preventDefault();
      act(position, 'remove', false);
    } else if (key.toLowerCase() === 'r') {
      event.preventDefault();
      act(position, event.shiftKey ? 'rotate-left' : 'rotate-right', false);
    } else {
      const target = arrowTarget(key, position);
      if (target !== undefined) {
        event.preventDefault();
        if (event.shiftKey) {
          session.selectSpan(anchor.current ?? position, target);
        }
        focusPage(keys[target]);
      }
    }
  }

  function arrowTarget(key: string, position: number): number | undefined {
    const last = keys.length - 1;
    switch (key) {
      case 'ArrowLeft':
        return Math.max(0, position - 1);
      case 'ArrowRight':
        return Math.min(last, position + 1);
      case 'ArrowUp':
      case 'ArrowDown':
        return verticalNeighbour(list.current, position, key === 'ArrowUp' ? -1 : 1);
      case 'Home':
        return 0;
      case 'End':
        return last;
      default:
        return undefined;
    }
  }

  /** Alt + arrows move the selected pages, or the page that has the focus. */
  function moveWithArrows(position: number, direction: -1 | 1): void {
    if (selection.has(position)) {
      session.shiftSelected(direction);
    } else {
      const target = position + direction;
      if (target >= 0 && target < keys.length) {
        session.movePage(position, target);
      }
    }
    focusPage(keys[position]);
  }

  function handleClick(position: number, withShift: boolean): void {
    if (withShift && anchor.current !== undefined) {
      session.selectSpan(anchor.current, position);
    } else {
      session.toggle(position);
      anchor.current = position;
    }
    setActiveKey(keys[position]);
  }

  function handleDragOver(event: DragEvent<HTMLElement>, position: number): void {
    if (drag.current() === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    const after = box.width > 0 && event.clientX > box.left + box.width / 2;
    if (dropAt?.position !== position || dropAt.after !== after) {
      setDropAt({ position, after });
    }
  }

  function handleDrop(event: DragEvent<HTMLElement>): void {
    const dragged = drag.current();
    const at = dropAt === undefined ? keys.length : dropAt.position + (dropAt.after ? 1 : 0);
    drag.end();
    setDropAt(undefined);
    if (dragged === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (dragged.kind === 'source') {
      session.insertSourcePage(dragged.sourceId, dragged.pageIndex, at);
    } else {
      // `at` counts the dragged page itself: once it is lifted, the pages after it move up.
      const target = at > dragged.position ? at - 1 : at;
      if (target !== dragged.position) {
        session.movePage(dragged.position, target);
      }
    }
  }

  if (sequence.isEmpty) {
    return (
      // An empty grid still takes the pages dragged from the files.
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions
      <div
        className="pg-empty"
        tabIndex={-1}
        onDragOver={(event) => {
          if (drag.current() !== undefined) {
            event.preventDefault();
          }
        }}
        onDrop={handleDrop}
      >
        <p>{t.empty}</p>
      </div>
    );
  }

  const sourceIndex = new Map(sources.map((source, index) => [source.id, index]));
  const cutStarts = new Set(props.parts?.map((part) => part.selection.positions[0]));
  const splitting = props.parts !== undefined;
  const menuPosition = menu === undefined ? -1 : keys.indexOf(menu.key);

  const card = (page: PageRef, position: number): ReactNode => {
    const index = sourceIndex.get(page.sourceId);
    const source = index === undefined ? undefined : sources[index];
    if (!page.isBlank && (index === undefined || source === undefined)) {
      return null;
    }
    return (
      <PageCard
        key={page.key}
        t={t}
        page={page}
        position={position}
        source={source}
        letter={index === undefined ? undefined : sourceLetter(index)}
        tint={index === undefined ? undefined : tintOf(index)}
        selected={selection.has(position)}
        active={position === activeIndex}
        drop={dropAt?.position === position ? (dropAt.after ? 'after' : 'before') : undefined}
        canCut={props.cutting && position > 0 && !cutStarts.has(position)}
        thumbnails={props.thumbnails}
        onClick={handleClick}
        onKey={handleKey}
        onMenu={openMenu}
        onCut={props.onCut}
        onDragStart={() => {
          drag.start({ kind: 'output', position });
        }}
        onDragEnd={() => {
          drag.end();
          setDropAt(undefined);
        }}
        onDragOver={(event) => {
          handleDragOver(event, position);
        }}
        onDrop={handleDrop}
      />
    );
  };

  const content =
    props.parts === undefined
      ? sequence.pages.map(card)
      : props.parts.map((part, partIndex) => {
          const positions = part.selection.positions;
          const first = (positions[0] ?? 0) + 1;
          const last = (positions[positions.length - 1] ?? 0) + 1;
          const label = `${t.part(partIndex + 1)} ${t.partPages(first, last)} ${part.name}`;
          return (
            <div key={part.name} role="group" aria-label={label} className="pg-part">
              <div className="part-head" aria-hidden="true">
                <span className="part-num">{t.part(partIndex + 1)}</span>
                <span>{t.partPages(first, last)}</span>
                <span className="part-file">{part.name}</span>
                {partIndex > 0 && (
                  <button
                    type="button"
                    className="part-uncut"
                    tabIndex={-1}
                    title={t.removeCut}
                    onClick={() => {
                      props.onCut(first - 1);
                    }}
                  >
                    <Icon name="scissors" size={15} />
                  </button>
                )}
              </div>
              <div className="pg-part-pages">
                {positions.map((position) => {
                  const page = sequence.at(position);
                  return page === undefined ? null : card(page, position);
                })}
              </div>
            </div>
          );
        });

  return (
    <div className="grid-wrap">
      {/* Dropping after the last page: the list itself takes the drop. */}
      <div
        ref={list}
        className={`pg-grid zoom-${String(props.zoom)}${splitting ? ' is-split' : ''}`}
        role="listbox"
        // Focusable from code only: the tab stop is the focused page (roving tabindex).
        tabIndex={-1}
        aria-multiselectable="true"
        aria-label={t.pages}
        onDragOver={(event) => {
          if (drag.current() !== undefined) {
            event.preventDefault();
            if (event.target === event.currentTarget && dropAt !== undefined) {
              setDropAt(undefined);
            }
          }
        }}
        onDrop={handleDrop}
      >
        {content}
      </div>
      {menu !== undefined && menuPosition !== -1 && (
        <PageMenu
          page={menuPosition + 1}
          at={menu.at}
          onClose={closeMenu}
          onAction={(action) => {
            setMenu(undefined);
            act(menuPosition, action, true);
          }}
        />
      )}
    </div>
  );
}

/**
 * The page in the next or the previous row, the closest to the same column. Without a
 * layout (no sizes, as in tests), the next or the previous page.
 */
function verticalNeighbour(
  list: HTMLDivElement | null,
  position: number,
  direction: -1 | 1,
): number {
  const options = [...(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
  const boxes = options.map((option) => option.getBoundingClientRect());
  const current = boxes[position];
  if (current === undefined || current.width === 0) {
    return Math.min(options.length - 1, Math.max(0, position + direction));
  }
  const rows = boxes
    .map((box, index) => ({ box, index }))
    .filter(({ box }) =>
      direction === 1 ? box.top > current.bottom - 1 : box.bottom < current.top + 1,
    );
  if (rows.length === 0) {
    return position;
  }
  const rowTop =
    direction === 1
      ? Math.min(...rows.map(({ box }) => box.top))
      : Math.max(...rows.map(({ box }) => box.top));
  const centre = current.left + current.width / 2;
  const row = rows.filter(({ box }) => Math.abs(box.top - rowTop) < 1);
  const closest = row.reduce((best, candidate) =>
    Math.abs(candidate.box.left + candidate.box.width / 2 - centre) <
    Math.abs(best.box.left + best.box.width / 2 - centre)
      ? candidate
      : best,
  );
  return closest.index;
}

interface PageCardProps {
  readonly t: Messages;
  readonly page: PageRef;
  readonly position: number;
  readonly source: SourceInfo | undefined;
  readonly letter: string | undefined;
  readonly tint: FileTint | undefined;
  readonly selected: boolean;
  readonly active: boolean;
  readonly drop: 'before' | 'after' | undefined;
  readonly canCut: boolean;
  readonly thumbnails: ThumbnailRenderer;
  readonly onClick: (position: number, withShift: boolean) => void;
  readonly onKey: (event: KeyboardEvent<HTMLDivElement>, position: number) => void;
  readonly onMenu: (position: number, at: { x: number; y: number }) => void;
  readonly onCut: (position: number) => void;
  readonly onDragStart: () => void;
  readonly onDragEnd: () => void;
  readonly onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  readonly onDrop: (event: DragEvent<HTMLDivElement>) => void;
}

/** One page of the grid: thumbnail, number, file badge, and the ⋯ button on hover. */
function PageCard({
  t,
  page,
  position,
  source,
  letter,
  tint,
  selected,
  active,
  drop,
  canCut,
  thumbnails,
  onClick,
  onKey,
  onMenu,
  onCut,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: PageCardProps): React.JSX.Element {
  const number = position + 1;
  const degrees = page.rotation.degrees;
  const origin = source === undefined ? t.blank : t.fromFile(page.pageIndex + 1, source.name);
  const turned = degrees === 0 ? '' : t.turned(degrees);
  const classes = [
    'pg',
    selected && 'is-selected',
    drop === 'before' && 'is-drop-before',
    drop === 'after' && 'is-drop-after',
  ].filter(Boolean);

  return (
    // Dragging is a mouse shortcut; Alt + arrows do the same with a keyboard (WCAG 2.5.7).
    <div
      role="option"
      className={classes.join(' ')}
      data-key={page.key}
      aria-selected={selected}
      aria-label={t.sheet(number, `${origin}${turned}`)}
      tabIndex={active ? 0 : -1}
      draggable
      onClick={(event) => {
        onClick(position, event.shiftKey);
      }}
      onKeyDown={(event) => {
        onKey(event, position);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.currentTarget.focus();
        onMenu(position, { x: event.clientX, y: event.clientY });
      }}
      onDragStart={(event) => {
        onDragStart();
        event.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <span className="pg-paper">
        <span className={`pg-sheet rotate-${String(degrees)}`}>
          {source === undefined ? (
            <span className="thumbnail thumbnail-blank" aria-hidden="true" />
          ) : (
            <PageThumbnail
              renderer={thumbnails}
              sourceId={source.id}
              file={source.file}
              pageIndex={page.pageIndex}
            />
          )}
        </span>
        {selected && (
          <span className="pg-check" aria-hidden="true">
            <Icon name="check" size={14} strokeWidth={2.6} />
          </span>
        )}
        {/* A mouse shortcut: the Menu key opens the same menu from the page itself. */}
        <button
          type="button"
          className="pg-more"
          tabIndex={-1}
          aria-hidden="true"
          title={t.actions(number)}
          onClick={(event) => {
            event.stopPropagation();
            const box = event.currentTarget.getBoundingClientRect();
            onMenu(position, { x: box.left, y: box.bottom + 4 });
          }}
        >
          <Icon name="dots" size={18} />
        </button>
        {degrees !== 0 && (
          <span className="pg-turn" aria-hidden="true">
            {degrees}°
          </span>
        )}
      </span>
      <span className="pg-cap" aria-hidden="true">
        <b>{number}</b>
        {letter !== undefined && (
          <span className={`src tint-${tint ?? 'coral'}`} title={source?.name}>
            {letter}
          </span>
        )}
        <span className="pg-file">
          {source === undefined ? t.blankCaption : t.caption(source.name, page.pageIndex + 1)}
        </span>
      </span>
      {canCut && (
        // A mouse shortcut: the "Ranges" field of the panel cuts the same way.
        <button
          type="button"
          className="pg-cut"
          tabIndex={-1}
          aria-hidden="true"
          title={t.cutBefore(number)}
          onClick={(event) => {
            event.stopPropagation();
            onCut(position);
          }}
        >
          <Icon name="scissors" size={15} />
        </button>
      )}
    </div>
  );
}
