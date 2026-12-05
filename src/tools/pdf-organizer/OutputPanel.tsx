import { useId, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';

import type { PageRef } from '../../engines/pdf/PageRef';
import type { PageSelection } from '../../engines/pdf/PageSelection';
import type { PageSequence } from '../../engines/pdf/PageSequence';
import { Icon } from '../../ui/icons';
import type { DragControl } from './dragging';
import { plural } from './format';
import { PagePicker } from './PagePicker';
import { PageThumbnail } from './PageThumbnail';
import type { PdfOrganizerSession, SourceInfo } from './PdfOrganizerSession';
import type { ThumbnailRenderer } from './thumbnails';

interface OutputPanelProps {
  readonly session: PdfOrganizerSession;
  readonly sources: readonly SourceInfo[];
  readonly sequence: PageSequence;
  readonly selection: PageSelection;
  readonly thumbnails: ThumbnailRenderer;
  readonly drag: DragControl;
  /** Selects the typed pages; returns the error to show next to the field, if any. */
  readonly onSelectPages: (input: string) => string | undefined;
  /** Shown between the title and the pages, e.g. the split form. */
  readonly children?: ReactNode;
}

/** The right column: the pages of the new PDF, to select, move, turn, copy or remove. */
export function OutputPanel({
  session,
  sources,
  sequence,
  selection,
  thumbnails,
  drag,
  onSelectPages,
  children,
}: OutputPanelProps): React.JSX.Element {
  const titleId = useId();
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const lastClicked = useRef<number | undefined>(undefined);
  /** Where a dragged page would land: before the page at this position. */
  const [dropAt, setDropAt] = useState<number | undefined>(undefined);

  function handleClick(position: number, withShift: boolean): void {
    const anchor = lastClicked.current;
    if (withShift && anchor !== undefined) {
      session.selectSpan(anchor, position);
    } else {
      session.toggle(position);
    }
    lastClicked.current = position;
  }

  /** Alt + arrows move the selected pages, or the page that has the focus. */
  function handleKey(event: KeyboardEvent<HTMLButtonElement>, position: number): void {
    if (!event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
      return;
    }
    event.preventDefault();
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    if (selection.has(position)) {
      session.shiftSelected(direction);
    } else {
      const target = position + direction;
      if (target >= 0 && target < sequence.length) {
        session.movePage(position, target);
      }
    }
  }

  function handleDragOver(event: DragEvent<HTMLElement>, position: number): void {
    if (drag.current() === undefined) {
      return;
    }
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const after = box.width > 0 && event.clientX > box.left + box.width / 2;
    setDropAt(after ? position + 1 : position);
  }

  function handleDrop(event: DragEvent<HTMLElement>): void {
    const dragged = drag.current();
    const at = dropAt ?? sequence.length;
    drag.end();
    setDropAt(undefined);
    if (dragged === undefined) {
      return;
    }
    event.preventDefault();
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

  const items: ReactNode[] = sequence.pages.map((page, position) => {
    const source = sourceById.get(page.sourceId);
    return source === undefined ? null : (
      <OutputPage
        key={page.key}
        page={page}
        position={position}
        source={source}
        multipleSources={sources.length > 1}
        selected={selection.has(position)}
        thumbnails={thumbnails}
        onClick={handleClick}
        onKey={handleKey}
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
        session={session}
      />
    );
  });
  const placeholder = (
    <li
      key="drop-here"
      className="output-drop-here"
      aria-hidden="true"
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={handleDrop}
    >
      <span>Glisse une page ici pour l’insérer</span>
    </li>
  );
  const shown =
    dropAt === undefined ? items : [...items.slice(0, dropAt), placeholder, ...items.slice(dropAt)];

  return (
    <section className="output-panel" aria-labelledby={titleId}>
      <div className="output-panel-head">
        <h2 id={titleId} className="display-title">
          Ton nouveau PDF
        </h2>
        {!selection.isEmpty && (
          <>
            <span className="output-selected">
              <strong>{plural(selection.size, 'page sélectionnée', 'pages sélectionnées')}</strong>
            </span>
            <span role="group" aria-label="Pages sélectionnées" className="output-selected-actions">
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  session.rotateSelected(1);
                }}
              >
                <Icon name="rotate" size={15} />
                Pivoter
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  session.duplicateSelected();
                }}
              >
                <Icon name="copy" size={15} />
                Dupliquer
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  session.keepSelected();
                }}
              >
                <Icon name="check" size={15} />
                Garder seulement
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  session.removeSelected();
                }}
              >
                <Icon name="trash" size={15} />
                Retirer
              </button>
            </span>
          </>
        )}
        <span className="output-hint">Glisse les pages, ou Alt + flèches</span>
      </div>
      {children}
      {!sequence.isEmpty && <PagePicker onSelect={onSelectPages} />}
      {sequence.isEmpty ? (
        // An empty list still takes the pages dragged from the files.
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          className="output-empty"
          onDragOver={(event) => {
            if (drag.current() !== undefined) {
              event.preventDefault();
              setDropAt(0);
            }
          }}
          onDrop={handleDrop}
        >
          <p>
            Aucune page pour l’instant. Ajoute celles de tes fichiers avec « Tout ajouter », ou
            glisse-les ici. « Annuler » fait revenir les pages retirées.
          </p>
        </div>
      ) : (
        // Dropping after the last page: the list itself takes the drop.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <ol
          className="output-pages"
          aria-label="Pages du nouveau PDF"
          onDragOver={(event) => {
            if (drag.current() !== undefined && event.target === event.currentTarget) {
              event.preventDefault();
              setDropAt(sequence.length);
            }
          }}
          onDrop={handleDrop}
        >
          {shown}
        </ol>
      )}
    </section>
  );
}

interface OutputPageProps {
  readonly page: PageRef;
  readonly position: number;
  readonly source: SourceInfo;
  readonly multipleSources: boolean;
  readonly selected: boolean;
  readonly thumbnails: ThumbnailRenderer;
  readonly session: PdfOrganizerSession;
  readonly onClick: (position: number, withShift: boolean) => void;
  readonly onKey: (event: KeyboardEvent<HTMLButtonElement>, position: number) => void;
  readonly onDragStart: () => void;
  readonly onDragEnd: () => void;
  readonly onDragOver: (event: DragEvent<HTMLLIElement>) => void;
  readonly onDrop: (event: DragEvent<HTMLLIElement>) => void;
}

function OutputPage({
  page,
  position,
  source,
  multipleSources,
  selected,
  thumbnails,
  session,
  onClick,
  onKey,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: OutputPageProps): React.JSX.Element {
  const number = position + 1;
  const degrees = page.rotation.degrees;
  const origin = multipleSources
    ? `page ${String(page.pageIndex + 1)} de ${source.name}`
    : `page ${String(page.pageIndex + 1)} d’origine`;
  const turned = degrees === 0 ? '' : `, pivotée de ${String(degrees)}°`;
  const sideways = degrees === 90 || degrees === 270;

  return (
    // Dragging is a mouse shortcut; Alt + arrows do the same with a keyboard (WCAG 2.5.7).
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      className={`output-page${selected ? ' is-selected' : ''}${sideways ? ' is-sideways' : ''}`}
      draggable
      onDragStart={(event) => {
        onDragStart();
        event.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <button
        type="button"
        className="output-page-sheet"
        aria-pressed={selected}
        aria-label={`Page ${String(number)} : ${origin}${turned}`}
        onClick={(event) => {
          onClick(position, event.shiftKey);
        }}
        onKeyDown={(event) => {
          onKey(event, position);
        }}
      >
        <span className={`output-page-turn rotate-${String(degrees)}`}>
          <PageThumbnail
            renderer={thumbnails}
            sourceId={source.id}
            file={source.file}
            pageIndex={page.pageIndex}
          />
        </span>
      </button>
      <span className="output-page-number" aria-hidden="true">
        {number}
      </span>
      <span className="output-page-tools" role="group" aria-label={`Page ${String(number)}`}>
        <button
          type="button"
          aria-label={`Pivoter la page ${String(number)}`}
          onClick={() => {
            session.rotatePage(position, 1);
          }}
        >
          <Icon name="rotate" size={16} strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label={`Dupliquer la page ${String(number)}`}
          onClick={() => {
            session.duplicatePage(position);
          }}
        >
          <Icon name="copy" size={16} strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label={`Retirer la page ${String(number)}`}
          onClick={() => {
            session.removePage(position);
          }}
        >
          <Icon name="trash" size={16} strokeWidth={2} />
        </button>
      </span>
    </li>
  );
}
