import { useId, useState, type ReactNode } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { defineMessages, useMessages } from '../../app/i18n/translations';
import { Icon, type IconName } from '../../ui/icons';
import type { DragControl } from './dragging';
import { FileInput } from './FileInput';
import { formatFor, sourceLetter, tintOf, type OrganizerFormat } from './format';
import { PagePicker } from './PagePicker';
import { PageThumbnail } from './PageThumbnail';
import type {
  OrganizerState,
  PdfOrganizerSession,
  PlannedPart,
  SourceInfo,
} from './PdfOrganizerSession';
import type { SplitSettings } from './splitSettings';
import { useSelectionTitle } from './useSelectionTitle';
import type { ThumbnailRenderer } from './thumbnails';

const messages = defineMessages({
  en: {
    panel: 'Actions',
    rotate: 'Rotate',
    left: 'Left',
    right: 'Right',
    rotateLeft: 'Rotate left',
    rotateRight: 'Rotate right',
    duplicate: 'Duplicate',
    remove: 'Remove',
    toStart: 'To the start',
    toEnd: 'To the end',
    keepOnly: 'Keep only',
    selectAll: 'Select all',
    selectNone: 'None',
    allPages: 'All pages',
    reverse: 'Reverse the order',
    blank: 'Blank page',
    odd: 'Odd pages',
    even: 'Even pages',
    clear: 'Empty the new PDF',
    split: 'Split into several files',
    legend: 'How to split',
    ranges: 'By ranges, one part per range',
    every: 'Every N pages',
    each: 'Page by page',
    rangesField: 'Ranges',
    sizeField: 'Pages per part',
    files: (format: OrganizerFormat, count: number) => format.plural(count, 'file', 'files'),
    summaryPages: (labels: string) => `: pages ${labels}.`,
    cutHint: 'Click between two pages to cut by hand.',
    yourFiles: 'Your files',
    page: 'page',
    pages: 'pages',
    removeFile: (file: string) => `Remove ${file}`,
    addHint: 'Click a page to add it at the end.',
    addPage: (page: number, file: string) => `Add page ${String(page)} of ${file}`,
    unused: ' (not in the new PDF)',
    addAll: 'Add all',
    addFiles: 'Add PDF files',
  },
  fr: {
    panel: 'Actions',
    rotate: 'Pivoter',
    left: 'À gauche',
    right: 'À droite',
    rotateLeft: 'Pivoter à gauche',
    rotateRight: 'Pivoter à droite',
    duplicate: 'Dupliquer',
    remove: 'Retirer',
    toStart: 'Au début',
    toEnd: 'À la fin',
    keepOnly: 'Garder seulement',
    selectAll: 'Tout sélectionner',
    selectNone: 'Aucune',
    allPages: 'Toutes les pages',
    reverse: 'Inverser l’ordre',
    blank: 'Page blanche',
    odd: 'Pages impaires',
    even: 'Pages paires',
    clear: 'Vider le nouveau PDF',
    split: 'Découper en plusieurs fichiers',
    legend: 'Comment découper',
    ranges: 'Par plages, une partie par plage',
    every: 'Toutes les N pages',
    each: 'Page par page',
    rangesField: 'Plages',
    sizeField: 'Pages par partie',
    files: (format: OrganizerFormat, count: number) => format.plural(count, 'fichier', 'fichiers'),
    summaryPages: (labels: string) => `${String.fromCharCode(0xa0)}: pages ${labels}.`,
    cutHint: 'Clique entre deux pages pour couper à la main.',
    yourFiles: 'Tes fichiers',
    page: 'page',
    pages: 'pages',
    removeFile: (file: string) => `Retirer ${file}`,
    addHint: 'Clique sur une page pour l’ajouter à la fin.',
    addPage: (page: number, file: string) => `Ajouter la page ${String(page)} de ${file}`,
    unused: ' (pas dans le nouveau PDF)',
    addAll: 'Tout ajouter',
    addFiles: 'Ajouter des PDF',
  },
});

/** Everything the actions need, from the organiser: one object for the panel and the drawer. */
export interface PanelModel {
  readonly session: PdfOrganizerSession;
  readonly state: OrganizerState;
  readonly thumbnails: ThumbnailRenderer;
  readonly drag: DragControl;
  /** Runs a change that removes pages, so that it can be reported. */
  readonly removing: (change: () => void) => void;
  /** Selects the typed pages; returns the error to show next to the field, if any. */
  readonly onSelectPages: (input: string) => string | undefined;
  readonly onAddPage: (sourceId: string, pageIndex: number) => void;
  readonly onRemoveSource: (sourceId: string) => void;
  readonly onAddFiles: (files: File[]) => void;
  readonly split: SplitModel;
}

export interface SplitModel {
  readonly on: boolean;
  readonly onToggle: () => void;
  readonly settings: SplitSettings;
  readonly onChange: (settings: SplitSettings) => void;
  readonly error: string;
  /** The parts the split gives, when the settings are valid. */
  readonly parts: readonly PlannedPart[] | undefined;
  /** Whether the parts are drawn on the pages (they follow each other). */
  readonly drawn: boolean;
}

/**
 * The actions panel fixed on the right (D-045): the selection, all the pages, the split
 * and the files, each in a section that folds. On a phone, the same sections fill a drawer.
 */
export function ActionPanel({ model }: { readonly model: PanelModel }): React.JSX.Element {
  const t = useMessages(messages);
  const title = useSelectionTitle(model.state.selection.size);
  const { split } = model;
  return (
    <aside className="org-panel" aria-label={t.panel}>
      <Section title={title} initiallyOpen>
        <SelectionActions model={model} />
      </Section>
      <Section title={t.allPages} initiallyOpen={false}>
        <AllPagesActions model={model} />
      </Section>
      <section className={`panel-sec${split.on ? ' is-open is-split' : ''}`}>
        <h2 className="panel-sec-title">
          <button type="button" role="switch" aria-checked={split.on} onClick={split.onToggle}>
            <Icon name="scissors" size={17} />
            {t.split}
            <span className={`org-switch${split.on ? ' is-on' : ''}`} aria-hidden="true" />
          </button>
        </h2>
        {split.on && (
          <div className="panel-sec-body">
            <SplitForm split={split} />
          </div>
        )}
      </section>
      <Section title={t.yourFiles} count={model.state.sources.length} initiallyOpen>
        <FilesList model={model} />
      </Section>
    </aside>
  );
}

function Section({
  title,
  count,
  initiallyOpen,
  children,
}: {
  readonly title: string;
  readonly count?: number;
  readonly initiallyOpen: boolean;
  readonly children: ReactNode;
}): React.JSX.Element {
  const [open, setOpen] = useState(initiallyOpen);
  const bodyId = useId();
  return (
    <section className={`panel-sec${open ? ' is-open' : ''}`}>
      <h2 className="panel-sec-title">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {title}
          {count !== undefined && (
            <span className="sec-count" aria-hidden="true">
              {count}
            </span>
          )}
          <Icon name="chevron-down" size={16} />
        </button>
      </h2>
      {open && (
        <div className="panel-sec-body" id={bodyId}>
          {children}
        </div>
      )}
    </section>
  );
}

function ActionButton({
  icon,
  label,
  name,
  wide = false,
  danger = false,
  disabled,
  onClick,
}: {
  readonly icon: IconName;
  readonly label: string;
  /** The accessible name, when the label alone says too little ("Left" → "Rotate left"). */
  readonly name?: string;
  readonly wide?: boolean;
  readonly danger?: boolean;
  readonly disabled: boolean;
  readonly onClick: () => void;
}): React.JSX.Element {
  const classes = ['pbtn', wide && 'is-wide', danger && 'is-danger'].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      className={classes}
      aria-label={name}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={17} />
      {label}
    </button>
  );
}

/** Rotate, copy, move, remove or keep the selected pages; select all, none, or by number. */
export function SelectionActions({
  model,
  hidePicker = false,
}: {
  readonly model: PanelModel;
  /** The phone drawer gives the number field its own row. */
  readonly hidePicker?: boolean;
}): React.JSX.Element {
  const t = useMessages(messages);
  const { session, state } = model;
  const none = state.selection.isEmpty || state.busy;
  return (
    <>
      <p className="pbtn-label" aria-hidden="true">
        {t.rotate}
      </p>
      <div className="pbtn-grid">
        <ActionButton
          icon="rotate-left"
          label={t.left}
          name={t.rotateLeft}
          disabled={none}
          onClick={() => {
            session.rotateSelected(-1);
          }}
        />
        <ActionButton
          icon="rotate"
          label={t.right}
          name={t.rotateRight}
          disabled={none}
          onClick={() => {
            session.rotateSelected(1);
          }}
        />
        <ActionButton
          icon="copy"
          label={t.duplicate}
          disabled={none}
          onClick={() => {
            session.duplicateSelected();
          }}
        />
        <ActionButton
          icon="trash"
          label={t.remove}
          disabled={none}
          onClick={() => {
            model.removing(() => {
              session.removeSelected();
            });
          }}
        />
        <ActionButton
          icon="to-start"
          label={t.toStart}
          disabled={none}
          onClick={() => {
            session.moveSelectedToStart();
          }}
        />
        <ActionButton
          icon="to-end"
          label={t.toEnd}
          disabled={none}
          onClick={() => {
            session.moveSelectedToEnd();
          }}
        />
        <ActionButton
          icon="keep"
          label={t.keepOnly}
          wide
          disabled={none}
          onClick={() => {
            model.removing(() => {
              session.keepSelected();
            });
          }}
        />
      </div>
      <p className="panel-links">
        <button
          type="button"
          className="link-button"
          disabled={state.sequence.isEmpty}
          onClick={() => {
            session.selectAll();
          }}
        >
          {t.selectAll}
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          className="link-button"
          disabled={state.selection.isEmpty}
          onClick={() => {
            session.clearSelection();
          }}
        >
          {t.selectNone}
        </button>
      </p>
      {!hidePicker && <PagePicker onSelect={model.onSelectPages} />}
    </>
  );
}

/** Reverse, add a blank page, keep odd or even pages, empty the new PDF. */
export function AllPagesActions({ model }: { readonly model: PanelModel }): React.JSX.Element {
  const t = useMessages(messages);
  const { session, state } = model;
  const noPage = state.sequence.isEmpty || state.busy;
  return (
    <div className="pbtn-grid">
      <ActionButton
        icon="swap"
        label={t.reverse}
        disabled={noPage}
        onClick={() => {
          session.reverse();
        }}
      />
      <ActionButton
        icon="file-plus"
        label={t.blank}
        disabled={state.busy}
        onClick={() => {
          session.addBlank();
        }}
      />
      <ActionButton
        icon="hash"
        label={t.odd}
        disabled={noPage}
        onClick={() => {
          session.selectOdd();
        }}
      />
      <ActionButton
        icon="hash"
        label={t.even}
        disabled={noPage}
        onClick={() => {
          session.selectEven();
        }}
      />
      <ActionButton
        icon="eraser"
        label={t.clear}
        wide
        danger
        disabled={noPage}
        onClick={() => {
          model.removing(() => {
            session.clearPages();
          });
        }}
      />
    </div>
  );
}

/** How to split: by ranges, every N pages or page by page, and what it gives. */
export function SplitForm({ split }: { readonly split: SplitModel }): React.JSX.Element {
  const locale = useLocale();
  const t = messages[locale];
  const format = formatFor(locale);
  const ids = { name: useId(), error: useId() };
  const { settings, onChange, error, parts } = split;
  const describedBy = error === '' ? undefined : ids.error;
  const choices: [SplitSettings['kind'], string][] = [
    ['ranges', t.ranges],
    ['every', t.every],
    ['each', t.each],
  ];
  return (
    <>
      <fieldset className="split-choice">
        <legend>{t.legend}</legend>
        {choices.map(([kind, label]) => (
          <label key={kind} className={settings.kind === kind ? 'is-checked' : undefined}>
            <input
              type="radio"
              name={ids.name}
              checked={settings.kind === kind}
              onChange={() => {
                onChange({ ...settings, kind });
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {settings.kind === 'ranges' && (
        <label className="field-inline">
          {t.rangesField}
          <input
            type="text"
            inputMode="numeric"
            placeholder="1-3, 4-8, 9-"
            value={settings.ranges}
            aria-describedby={describedBy}
            aria-invalid={error !== ''}
            onChange={(event) => {
              onChange({ ...settings, ranges: event.target.value });
            }}
          />
        </label>
      )}
      {settings.kind === 'every' && (
        <label className="field-inline">
          {t.sizeField}
          <input
            type="number"
            min={1}
            step={1}
            value={settings.size}
            aria-describedby={describedBy}
            aria-invalid={error !== ''}
            onChange={(event) => {
              onChange({ ...settings, size: event.target.value });
            }}
          />
        </label>
      )}
      {error !== '' && (
        <p id={ids.error} className="field-error">
          {error}
        </p>
      )}
      {parts !== undefined && parts.length > 0 && (
        <p className="split-sum">
          <strong>{t.files(format, parts.length)}</strong>
          {t.summaryPages(parts.map((part) => part.label).join(', '))}
          {split.drawn && ` ${t.cutHint}`}
        </p>
      )}
    </>
  );
}

/** The loaded files: unfold one to add its pages back, remove it, or add more files. */
export function FilesList({ model }: { readonly model: PanelModel }): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <>
      <ul className="org-files">
        {model.state.sources.map((source, index) => (
          <FileRow key={source.id} model={model} source={source} index={index} />
        ))}
      </ul>
      <FileInput
        className="btn btn-ghost btn-small add-files"
        disabled={model.state.busy}
        onFiles={model.onAddFiles}
      >
        <Icon name="plus" size={16} />
        {t.addFiles}
      </FileInput>
    </>
  );
}

function FileRow({
  model,
  source,
  index,
}: {
  readonly model: PanelModel;
  readonly source: SourceInfo;
  readonly index: number;
}): React.JSX.Element {
  const locale = useLocale();
  const t = messages[locale];
  const format = formatFor(locale);
  const [open, setOpen] = useState(false);
  const pagesId = useId();
  const used = model.state.sequence.usedPageIndexes(source.id);
  const { busy } = model.state;

  return (
    <li className={`org-file${open ? ' is-open' : ''}`}>
      <div className="org-file-head">
        <span className={`src src-big tint-${tintOf(index)}`} aria-hidden="true">
          {sourceLetter(index)}
        </span>
        <button
          type="button"
          className="org-file-name"
          aria-expanded={open}
          aria-controls={open ? pagesId : undefined}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <strong>{source.name}</strong>
          <span>
            {format.plural(source.pageCount, t.page, t.pages)} · {format.bytes(source.size)}
          </span>
        </button>
        <button
          type="button"
          className="icon-button icon-button-small"
          aria-label={t.removeFile(source.name)}
          onClick={() => {
            model.onRemoveSource(source.id);
          }}
        >
          <Icon name="close" size={16} />
        </button>
      </div>
      {open && (
        <div className="org-file-pages" id={pagesId}>
          <p className="org-file-hint">{t.addHint}</p>
          <ol className="mini-grid">
            {Array.from({ length: source.pageCount }, (_, pageIndex) => {
              const unused = !used.has(pageIndex);
              const add = (): void => {
                if (!busy) {
                  model.onAddPage(source.id, pageIndex);
                }
              };
              return (
                <li key={pageIndex}>
                  {/* Dragging the page into the grid is a shortcut: a click, Enter or Space
                      add it too. Not a <button>: browsers start no drag from inside one. */}
                  <div
                    role="button"
                    tabIndex={busy ? -1 : 0}
                    aria-disabled={busy}
                    draggable={!busy}
                    className={`mini${unused ? ' is-unused' : ''}`}
                    aria-label={`${t.addPage(pageIndex + 1, source.name)}${unused ? t.unused : ''}`}
                    onDragStart={(event) => {
                      model.drag.start({ kind: 'source', sourceId: source.id, pageIndex });
                      event.dataTransfer.effectAllowed = 'copy';
                    }}
                    onDragEnd={model.drag.end}
                    onClick={add}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        add();
                      }
                    }}
                  >
                    <PageThumbnail
                      renderer={model.thumbnails}
                      sourceId={source.id}
                      file={source.file}
                      pageIndex={pageIndex}
                    />
                    <span className="mini-plus" aria-hidden="true">
                      <Icon name="plus" size={14} strokeWidth={2.6} />
                    </span>
                  </div>
                  <span aria-hidden="true">{pageIndex + 1}</span>
                </li>
              );
            })}
          </ol>
          <p className="org-file-actions">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              disabled={busy}
              onClick={() => {
                model.session.addSourcePages(source.id);
              }}
            >
              {t.addAll}
            </button>
          </p>
        </div>
      )}
    </li>
  );
}
