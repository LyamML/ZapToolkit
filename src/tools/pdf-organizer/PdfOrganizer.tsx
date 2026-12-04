import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
  type SyntheticEvent,
} from 'react';

import { FavoriteToggle } from '../../app/favorites/FavoriteToggle';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import type { PdfLimits } from '../../engines/pdf/PdfLimits';
import { DropZone } from '../../ui/DropZone';
import { saveFile } from '../../ui/saveFile';
import { ToolHelp } from '../../ui/ToolHelp';
import { messageFor } from './messages';
import { PageThumbnail } from './PageThumbnail';
import type { OutputFile, PdfOrganizerSession, SplitMode } from './PdfOrganizerSession';
import { presetFor } from './presets';
import type { ThumbnailRenderer } from './thumbnails';

interface PdfOrganizerProps {
  readonly alias: ToolAlias;
  readonly session: PdfOrganizerSession;
  readonly thumbnails: ThumbnailRenderer;
  readonly limits: PdfLimits;
  readonly loadExample: () => Promise<File>;
  /** Files dropped on the home page, opened as soon as the organiser shows. */
  readonly initialFiles?: readonly File[];
}

/** Id of the organiser in the registry and the catalogue: its favourite is shared by all aliases. */
const PDF_ORGANIZER_ID = 'pdf-organizer';

const numbers = new Intl.NumberFormat('fr-FR');
const MB = 1024 * 1024;

function plural(count: number, singular: string, pluralForm: string): string {
  return `${numbers.format(count)} ${count > 1 ? pluralForm : singular}`;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/** The PDF organiser: drop zone, file list, page grid, actions and help. */
export function PdfOrganizer({
  alias,
  session,
  thumbnails,
  limits,
  loadExample,
  initialFiles = [],
}: PdfOrganizerProps): React.JSX.Element {
  const subscribe = useCallback((listener: () => void) => session.subscribe(listener), [session]);
  const state = useSyncExternalStore(subscribe, () => session.getState());
  const preset = presetFor(alias.preset);
  const ids = { range: useId(), rangeError: useId(), split: useId(), splitError: useId() };

  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [rangeInput, setRangeInput] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [splitKind, setSplitKind] = useState<SplitMode['kind']>('ranges');
  const [splitRanges, setSplitRanges] = useState('');
  const [splitSize, setSplitSize] = useState('1');
  const [splitError, setSplitError] = useState('');
  const lastToggled = useRef<number | undefined>(undefined);
  const dragged = useRef<number | undefined>(undefined);

  const { sources, sequence, selection, busy } = state;
  const hasPages = !sequence.isEmpty;
  const nothingSelected = selection.isEmpty;
  const sourceById = new Map(sources.map((source) => [source.id, source]));

  // Ctrl+Z / Ctrl+Maj+Z (or Ctrl+Y) undo and redo changes to the pages.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if (!(event.ctrlKey || event.metaKey) || isTyping(event.target)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        session.undo();
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        session.redo();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, [session]);

  const addFiles = useCallback(
    async (files: File[]) => {
      setErrors([]);
      setStatus(
        files.length > 1 ? `Lecture de ${String(files.length)} fichiers…` : 'Lecture du fichier…',
      );
      const rejected = await session.addFiles(files);
      const added = files.length - rejected.length;
      setErrors(rejected.map((rejection) => messageFor(rejection.error, limits)));
      setStatus(added > 0 ? `${plural(added, 'fichier ajouté', 'fichiers ajoutés')}.` : '');
    },
    [session, limits],
  );

  // Opened once, even when React runs effects twice in development.
  const initialOpened = useRef(false);
  useEffect(() => {
    if (!initialOpened.current && initialFiles.length > 0) {
      initialOpened.current = true;
      void addFiles([...initialFiles]);
    }
  }, [initialFiles, addFiles]);

  /** `handleError` returns true when it has shown the error itself. */
  async function download(
    work: () => Promise<OutputFile>,
    handleError: (error: unknown) => boolean = () => false,
  ): Promise<void> {
    setErrors([]);
    setStatus('Création du fichier…');
    try {
      const output = await work();
      saveFile(output.bytes, output.name, output.type);
      setStatus(`C’est prêt : ${output.name}`);
    } catch (error) {
      setStatus('');
      if (!handleError(error)) {
        setErrors([messageFor(error, limits)]);
      }
    }
  }

  function handleSelectPages(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    try {
      session.selectPages(rangeInput);
      setRangeError('');
    } catch (error) {
      setRangeError(messageFor(error, limits));
    }
  }

  function handleSplit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    let mode: SplitMode;
    if (splitKind === 'ranges') {
      mode = { kind: 'ranges', input: splitRanges };
    } else if (splitKind === 'every') {
      const size = Number(splitSize);
      if (!Number.isInteger(size) || size < 1) {
        setSplitError('Indique un nombre entier de pages, 1 ou plus.');
        return;
      }
      mode = { kind: 'every', size };
    } else {
      mode = { kind: 'each' };
    }
    setSplitError('');
    void download(
      () => session.split(mode),
      // A wrong range belongs next to its field, not in the general error list.
      (error) => {
        if (!(error instanceof InvalidRangeError)) {
          return false;
        }
        setSplitError(messageFor(error, limits));
        return true;
      },
    );
  }

  function handleToggle(position: number, withShift: boolean): void {
    const anchor = lastToggled.current;
    if (withShift && anchor !== undefined) {
      session.selectSpan(anchor, position);
    } else {
      session.toggle(position);
    }
    lastToggled.current = position;
  }

  function handleDrop(event: DragEvent<HTMLLIElement>, target: number): void {
    const from = dragged.current;
    dragged.current = undefined;
    if (from !== undefined && from !== target) {
      event.preventDefault();
      session.movePage(from, target);
    }
  }

  const splitPanel = (
    <section className="organizer-panel" aria-labelledby={ids.split}>
      <h2 id={ids.split}>Découper</h2>
      <form onSubmit={handleSplit} className="split-form" noValidate>
        <fieldset>
          <legend>Comment découper</legend>
          <label className="choice">
            <input
              type="radio"
              name="split-kind"
              checked={splitKind === 'ranges'}
              onChange={() => {
                setSplitKind('ranges');
              }}
            />
            Par plages, une partie par plage
          </label>
          <label className="choice">
            <input
              type="radio"
              name="split-kind"
              checked={splitKind === 'every'}
              onChange={() => {
                setSplitKind('every');
              }}
            />
            Toutes les N pages
          </label>
          <label className="choice">
            <input
              type="radio"
              name="split-kind"
              checked={splitKind === 'each'}
              onChange={() => {
                setSplitKind('each');
              }}
            />
            Page par page
          </label>
        </fieldset>
        {splitKind === 'ranges' && (
          <label className="field">
            Plages
            <input
              type="text"
              inputMode="numeric"
              placeholder="1-3, 4-8, 9-"
              value={splitRanges}
              aria-describedby={splitError === '' ? undefined : ids.splitError}
              aria-invalid={splitError !== ''}
              onChange={(event) => {
                setSplitRanges(event.target.value);
              }}
            />
          </label>
        )}
        {splitKind === 'every' && (
          <label className="field">
            Pages par partie
            <input
              type="number"
              min={1}
              step={1}
              value={splitSize}
              aria-describedby={splitError === '' ? undefined : ids.splitError}
              aria-invalid={splitError !== ''}
              onChange={(event) => {
                setSplitSize(event.target.value);
              }}
            />
          </label>
        )}
        {splitError !== '' && (
          <p id={ids.splitError} className="field-error">
            {splitError}
          </p>
        )}
        <button
          type="submit"
          className={preset.splitFirst ? 'button button-primary' : 'button'}
          disabled={!hasPages || busy}
        >
          Télécharger les parties
        </button>
      </form>
    </section>
  );

  return (
    <div className="tool-page organizer">
      <header className="tool-header">
        <div className="tool-title-row">
          <h1>{alias.title}</h1>
          <FavoriteToggle toolId={PDF_ORGANIZER_ID} toolName={alias.title} variant="page" />
        </div>
        <p className="tool-lead">{alias.description}</p>
      </header>

      <DropZone
        accept="application/pdf,.pdf"
        multiple
        buttonLabel={hasPages ? 'Ajouter des fichiers' : 'Choisir des fichiers'}
        onFiles={(files) => {
          void addFiles(files);
        }}
        disabled={busy}
      >
        <p>Dépose tes PDF ici, ou colle-les avec Ctrl+V.</p>
        <p className="muted">Rien ne quitte ton appareil.</p>
      </DropZone>

      <p role="status" className="organizer-status">
        {status}
      </p>
      {errors.length > 0 && (
        <div role="alert" className="organizer-errors">
          <ul>
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {sources.length > 0 && (
        <section className="organizer-panel" aria-labelledby="organizer-files">
          <h2 id="organizer-files">Fichiers</h2>
          <ol className="file-list">
            {sequence.sourceIds().map((sourceId, index, order) => {
              const source = sourceById.get(sourceId);
              if (source === undefined) {
                return null;
              }
              return (
                <li key={sourceId} className="file-row">
                  <span className="file-name">{source.name}</span>
                  <span className="muted">
                    {plural(source.pageCount, 'page', 'pages')},{' '}
                    {numbers.format(Math.max(0.1, Math.round((source.size / MB) * 10) / 10))} Mo
                  </span>
                  <span className="file-actions">
                    <button
                      type="button"
                      className="button button-small"
                      aria-label={`Monter ${source.name}`}
                      disabled={index === 0}
                      onClick={() => {
                        session.moveSource(sourceId, -1);
                      }}
                    >
                      Monter
                    </button>
                    <button
                      type="button"
                      className="button button-small"
                      aria-label={`Descendre ${source.name}`}
                      disabled={index === order.length - 1}
                      onClick={() => {
                        session.moveSource(sourceId, 1);
                      }}
                    >
                      Descendre
                    </button>
                    <button
                      type="button"
                      className="button button-small"
                      aria-label={`Retirer ${source.name}`}
                      onClick={() => {
                        thumbnails.forget(sourceId);
                        session.removeSource(sourceId);
                      }}
                    >
                      Retirer
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {sources.length > 0 && preset.splitFirst && splitPanel}

      {sources.length > 0 && (
        <section className="organizer-panel" aria-labelledby="organizer-pages">
          <div className="pages-heading">
            <h2 id="organizer-pages">Pages</h2>
            <p className="muted">
              {plural(sequence.length, 'page', 'pages')}
              {nothingSelected
                ? ''
                : `, ${plural(selection.size, 'sélectionnée', 'sélectionnées')}`}
            </p>
          </div>

          <div className="toolbar">
            <form className="range-form" onSubmit={handleSelectPages}>
              <label htmlFor={ids.range}>Sélectionner les pages</label>
              <input
                id={ids.range}
                type="text"
                inputMode="numeric"
                placeholder="1-3, 7"
                value={rangeInput}
                aria-describedby={rangeError === '' ? undefined : ids.rangeError}
                aria-invalid={rangeError !== ''}
                onChange={(event) => {
                  setRangeInput(event.target.value);
                }}
              />
              <button type="submit" className="button button-small">
                Sélectionner
              </button>
              {rangeError !== '' && (
                <p id={ids.rangeError} className="field-error">
                  {rangeError}
                </p>
              )}
            </form>

            <div role="group" aria-label="Sélection" className="toolbar-group">
              <button
                type="button"
                className="button button-small"
                onClick={() => {
                  session.selectAll();
                }}
              >
                Tout sélectionner
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={nothingSelected}
                onClick={() => {
                  session.clearSelection();
                }}
              >
                Tout désélectionner
              </button>
            </div>

            <div role="group" aria-label="Pages sélectionnées" className="toolbar-group">
              <button
                type="button"
                className="button button-small"
                disabled={nothingSelected}
                onClick={() => {
                  session.rotateSelected(-1);
                }}
              >
                Pivoter à gauche
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={nothingSelected}
                onClick={() => {
                  session.rotateSelected(1);
                }}
              >
                Pivoter à droite
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={nothingSelected}
                onClick={() => {
                  session.shiftSelected(-1);
                }}
              >
                Déplacer avant
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={nothingSelected}
                onClick={() => {
                  session.shiftSelected(1);
                }}
              >
                Déplacer après
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={nothingSelected}
                onClick={() => {
                  session.keepSelected();
                }}
              >
                Garder la sélection
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={nothingSelected}
                onClick={() => {
                  session.removeSelected();
                }}
              >
                Retirer la sélection
              </button>
            </div>

            <div role="group" aria-label="Toutes les pages" className="toolbar-group">
              <button
                type="button"
                className="button button-small"
                onClick={() => {
                  session.reverse();
                }}
              >
                Inverser l’ordre
              </button>
              <button
                type="button"
                className="button button-small"
                onClick={() => {
                  session.keepOdd();
                }}
              >
                Garder les pages impaires
              </button>
              <button
                type="button"
                className="button button-small"
                onClick={() => {
                  session.keepEven();
                }}
              >
                Garder les pages paires
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={!state.canUndo}
                onClick={() => {
                  session.undo();
                }}
              >
                Annuler
              </button>
              <button
                type="button"
                className="button button-small"
                disabled={!state.canRedo}
                onClick={() => {
                  session.redo();
                }}
              >
                Rétablir
              </button>
              <button
                type="button"
                className="button button-small"
                onClick={() => {
                  for (const source of sources) {
                    thumbnails.forget(source.id);
                  }
                  session.clear();
                  setStatus('');
                  setErrors([]);
                }}
              >
                Tout vider
              </button>
            </div>
          </div>

          {hasPages ? (
            <ol className="page-grid">
              {sequence.pages.map((page, position) => {
                const source = sourceById.get(page.sourceId);
                if (source === undefined) {
                  return null;
                }
                const selected = selection.has(position);
                const turned =
                  page.rotation.degrees === 0
                    ? ''
                    : `, pivotée de ${String(page.rotation.degrees)}°`;
                return (
                  // Dragging is a mouse shortcut; the "Déplacer" buttons do the same (WCAG 2.5.7).
                  // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
                  <li
                    key={page.key}
                    className={selected ? 'page-card is-selected' : 'page-card'}
                    draggable
                    onDragStart={(event) => {
                      dragged.current = position;
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(event) => {
                      if (dragged.current !== undefined) {
                        event.preventDefault();
                      }
                    }}
                    onDrop={(event) => {
                      handleDrop(event, position);
                    }}
                  >
                    <div className={`page-preview rotate-${String(page.rotation.degrees)}`}>
                      <PageThumbnail
                        renderer={thumbnails}
                        sourceId={source.id}
                        file={source.file}
                        pageIndex={page.pageIndex}
                      />
                    </div>
                    <label className="page-label">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => undefined}
                        onClick={(event) => {
                          handleToggle(position, event.shiftKey);
                        }}
                        aria-label={`Page ${String(position + 1)} : page ${String(page.pageIndex + 1)} de ${source.name}${turned}`}
                      />
                      <span aria-hidden="true">{position + 1}</span>
                    </label>
                    {/* Where the page comes from, when it is not obvious from its position. */}
                    {(sources.length > 1 || page.pageIndex !== position) && (
                      <span className="page-origin muted" aria-hidden="true">
                        {sources.length > 1
                          ? `${source.name}, p. ${String(page.pageIndex + 1)}`
                          : `p. ${String(page.pageIndex + 1)} d’origine`}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="muted">
              Toutes les pages ont été retirées. « Annuler » les fait revenir.
            </p>
          )}
        </section>
      )}

      {sources.length > 0 && (
        <div className="organizer-actions">
          <button
            type="button"
            className={preset.splitFirst ? 'button' : 'button button-primary'}
            disabled={!hasPages || busy}
            onClick={() => {
              void download(() => session.exportPdf(preset.suffix));
            }}
          >
            {preset.downloadLabel}
          </button>
          {!hasPages && <p className="muted">Ajoute au moins une page pour télécharger.</p>}
        </div>
      )}

      {sources.length > 0 && !preset.splitFirst && (
        <details className="organizer-more">
          <summary>Découper en plusieurs fichiers</summary>
          {splitPanel}
        </details>
      )}

      <ToolHelp
        steps={preset.steps}
        action={
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => {
              void loadExample()
                .then((file) => addFiles([file]))
                .catch(() => {
                  setErrors(['L’exemple n’a pas pu être chargé.']);
                });
            }}
          >
            Essayer avec un exemple
          </button>
        }
        tips={[
          'Les plages s’écrivent 1-3, 7, 10- : « 10- » va jusqu’à la dernière page.',
          'Glisse une page pour la déplacer, ou coche-la et utilise « Déplacer avant » et « Déplacer après ». Maj+clic coche toutes les pages entre deux clics.',
          'Ctrl+Z annule la dernière modification des pages. Retirer un fichier, en revanche, est définitif.',
          'Les signets, les champs de formulaire et les liens internes ne sont pas toujours conservés.',
          'Les PDF protégés par un mot de passe ne sont pas acceptés.',
          `Jusqu’à ${numbers.format(limits.maxFiles)} fichiers, ${numbers.format(limits.maxFileBytes / MB)} Mo par fichier et ${numbers.format(limits.maxTotalPages)} pages au total.`,
        ]}
      />
    </div>
  );
}
