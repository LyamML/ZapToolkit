import { useId, useState, type SyntheticEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { defineMessages, useMessages } from '../../app/i18n/translations';
import type { PageSequence } from '../../engines/pdf/PageSequence';
import { Icon } from '../../ui/icons';
import type { DragControl } from './dragging';
import { formatFor, sourceLetter } from './format';
import { PageThumbnail } from './PageThumbnail';
import type { SourceInfo } from './PdfOrganizerSession';
import type { ThumbnailRenderer } from './thumbnails';

const TINTS = ['yellow', 'blue', 'green', 'violet', 'coral'] as const;

const messages = defineMessages({
  en: {
    title: 'Your files',
    page: 'page',
    pages: 'pages',
    moveUp: (file: string) => `Move ${file} up`,
    moveDown: (file: string) => `Move ${file} down`,
    remove: (file: string) => `Remove ${file}`,
    pagesOf: (file: string) => `Pages of ${file}`,
    addPage: (page: number, file: string) => `Add page ${String(page)} of ${file}`,
    addAtEnd: 'Add at the end of the new PDF',
    unused: ' (not in the new PDF)',
    addAll: 'Add all',
    choose: 'Choose pages',
    pagesToAdd: 'Pages to add',
    add: 'Add',
  },
  fr: {
    title: 'Tes fichiers',
    page: 'page',
    pages: 'pages',
    moveUp: (file: string) => `Monter ${file}`,
    moveDown: (file: string) => `Descendre ${file}`,
    remove: (file: string) => `Retirer ${file}`,
    pagesOf: (file: string) => `Pages de ${file}`,
    addPage: (page: number, file: string) => `Ajouter la page ${String(page)} de ${file}`,
    addAtEnd: 'Ajouter à la fin du nouveau PDF',
    unused: ' (pas dans le nouveau PDF)',
    addAll: 'Tout ajouter',
    choose: 'Choisir des pages',
    pagesToAdd: 'Pages à ajouter',
    add: 'Ajouter',
  },
});

interface SourcePanelProps {
  readonly sources: readonly SourceInfo[];
  readonly sequence: PageSequence;
  readonly thumbnails: ThumbnailRenderer;
  readonly drag: DragControl;
  readonly busy: boolean;
  readonly onAddAll: (sourceId: string) => void;
  /** Adds one page of the file at the end of the new PDF. */
  readonly onAddPage: (sourceId: string, pageIndex: number) => void;
  /** Adds the pages typed by the user; returns the error to show next to the field, if any. */
  readonly onAddPages: (sourceId: string, input: string) => string | undefined;
  readonly onMove: (sourceId: string, direction: -1 | 1) => void;
  readonly onRemove: (sourceId: string) => void;
}

/** The left column: every loaded file, with its pages; those left out of the new PDF fade. */
export function SourcePanel({ sources, ...props }: SourcePanelProps): React.JSX.Element {
  const t = useMessages(messages);
  const titleId = useId();
  // Files in the order of their pages in the new PDF, the unused ones last.
  const order = props.sequence.sourceIds();
  const sorted = [...sources].sort(
    (a, b) => rank(order, a.id, sources.length) - rank(order, b.id, sources.length),
  );
  return (
    <section className="source-panel" aria-labelledby={titleId}>
      <h2 id={titleId} className="source-panel-title">
        {t.title}
      </h2>
      {sorted.map((source, index) => (
        <SourceCard
          key={source.id}
          source={source}
          letter={sourceLetter(sources.indexOf(source))}
          tint={TINTS[sources.indexOf(source) % TINTS.length] ?? 'yellow'}
          first={index === 0}
          last={index === sorted.length - 1}
          canMove={sources.length > 1}
          {...props}
        />
      ))}
    </section>
  );
}

function rank(order: readonly string[], id: string, fallback: number): number {
  const position = order.indexOf(id);
  return position === -1 ? fallback : position;
}

interface SourceCardProps extends Omit<SourcePanelProps, 'sources'> {
  readonly source: SourceInfo;
  readonly letter: string;
  readonly tint: (typeof TINTS)[number];
  readonly first: boolean;
  readonly last: boolean;
  readonly canMove: boolean;
}

function SourceCard({
  source,
  letter,
  tint,
  first,
  last,
  canMove,
  sequence,
  thumbnails,
  drag,
  busy,
  onAddAll,
  onAddPage,
  onAddPages,
  onMove,
  onRemove,
}: SourceCardProps): React.JSX.Element {
  const locale = useLocale();
  const t = messages[locale];
  const format = formatFor(locale);
  const ids = { pages: useId(), field: useId(), error: useId() };
  const [choosing, setChoosing] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const used = sequence.usedPageIndexes(source.id);

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const problem = onAddPages(source.id, input);
    setError(problem ?? '');
    if (problem === undefined) {
      setInput('');
      setChoosing(false);
    }
  }

  return (
    <section className="source-card" aria-label={source.name}>
      <div className="source-card-head">
        <span className={`source-badge tint-${tint}`} aria-hidden="true">
          {letter}
        </span>
        <span className="source-card-name">
          <strong>{source.name}</strong>
          <span>
            {format.plural(source.pageCount, t.page, t.pages)}, {format.bytes(source.size)}
          </span>
        </span>
        <span className="source-card-actions">
          {canMove && (
            <>
              <button
                type="button"
                className="icon-button"
                aria-label={t.moveUp(source.name)}
                disabled={first || used.size === 0}
                onClick={() => {
                  onMove(source.id, -1);
                }}
              >
                <Icon name="chevron-up" size={16} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={t.moveDown(source.name)}
                disabled={last || used.size === 0}
                onClick={() => {
                  onMove(source.id, 1);
                }}
              >
                <Icon name="chevron-down" size={16} />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label={t.remove(source.name)}
            onClick={() => {
              onRemove(source.id);
            }}
          >
            <Icon name="close" size={16} />
          </button>
        </span>
      </div>

      <ol className="source-pages" id={ids.pages} aria-label={t.pagesOf(source.name)}>
        {Array.from({ length: source.pageCount }, (_, pageIndex) => {
          const unused = !used.has(pageIndex);
          return (
            // Dragging a page into the new PDF is a shortcut: the button inside does the same.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <li
              key={pageIndex}
              className={unused ? 'source-page is-unused' : 'source-page'}
              draggable
              onDragStart={(event) => {
                drag.start({ kind: 'source', sourceId: source.id, pageIndex });
                event.dataTransfer.effectAllowed = 'copy';
              }}
              onDragEnd={drag.end}
            >
              <button
                type="button"
                className="source-page-add"
                aria-label={t.addPage(pageIndex + 1, source.name)}
                title={t.addAtEnd}
                disabled={busy}
                onClick={() => {
                  onAddPage(source.id, pageIndex);
                }}
              >
                <span className="source-page-sheet">
                  <PageThumbnail
                    renderer={thumbnails}
                    sourceId={source.id}
                    file={source.file}
                    pageIndex={pageIndex}
                  />
                  <span className="source-page-plus" aria-hidden="true">
                    <Icon name="plus" size={14} strokeWidth={2.5} />
                  </span>
                </span>
              </button>
              <span className="source-page-number">
                {pageIndex + 1}
                {unused && <span className="visually-hidden">{t.unused}</span>}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="source-card-buttons">
        <button
          type="button"
          className="soft-button"
          disabled={busy}
          onClick={() => {
            onAddAll(source.id);
          }}
        >
          <Icon name="plus" size={15} strokeWidth={2} />
          {t.addAll}
        </button>
        <button
          type="button"
          className="soft-button"
          aria-expanded={choosing}
          disabled={busy}
          onClick={() => {
            setChoosing(!choosing);
            setError('');
          }}
        >
          {t.choose}
        </button>
      </div>

      {choosing && (
        <form className="source-choose" onSubmit={handleSubmit} noValidate>
          <label htmlFor={ids.field}>{t.pagesToAdd}</label>
          <span className="source-choose-row">
            <input
              id={ids.field}
              type="text"
              inputMode="numeric"
              placeholder="1-3, 7"
              // The field only shows up when asked for: it can take the focus at once.
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              value={input}
              aria-describedby={error === '' ? undefined : ids.error}
              aria-invalid={error !== ''}
              onChange={(event) => {
                setInput(event.target.value);
              }}
            />
            <button type="submit" className="soft-button">
              {t.add}
            </button>
          </span>
          {error !== '' && (
            <p id={ids.error} className="field-error">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
