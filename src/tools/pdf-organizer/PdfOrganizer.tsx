import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import type { PdfLimits } from '../../engines/pdf/PdfLimits';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { ToolHelp } from '../../ui/ToolHelp';
import { ActionBar } from './ActionBar';
import type { DragControl, DraggedPage } from './dragging';
import { formatBytes, formatNumber, plural } from './format';
import { messageFor } from './messages';
import { OptionsMenu } from './OptionsMenu';
import { OrganizerHeader } from './OrganizerHeader';
import { OutputPanel } from './OutputPanel';
import { PdfDrop } from './PdfDrop';
import type { OutputFile, PdfOrganizerSession, SplitMode } from './PdfOrganizerSession';
import { presetFor } from './presets';
import { SourcePanel } from './SourcePanel';
import { SplitForm } from './SplitForm';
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

const MB = 1024 * 1024;

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/**
 * The PDF organiser (D-033 point 5, D-038): the loaded files on the left, the new PDF on
 * the right, and a bar at the bottom to save it. With no file yet, a large drop zone.
 */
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
  const splitFormId = useId();

  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [splitError, setSplitError] = useState('');
  // Open from the start on the "split" address; otherwise opened from the bottom bar.
  const [splitting, setSplitting] = useState(preset.splitFirst);
  const dragged = useRef<DraggedPage | undefined>(undefined);
  const drag = useMemo<DragControl>(
    () => ({
      current: () => dragged.current,
      start: (page) => {
        dragged.current = page;
      },
      end: () => {
        dragged.current = undefined;
      },
    }),
    [],
  );

  const { sources, sequence, selection, busy } = state;
  const hasFiles = sources.length > 0;
  const hasPages = !sequence.isEmpty;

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

  // PDF pasted with Ctrl+V, anywhere on the page but in a field.
  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length > 0 && !isTyping(event.target)) {
        event.preventDefault();
        void addFiles(files);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [addFiles]);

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

  function split(mode: SplitMode): void {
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

  /** Runs a change typed as page numbers; returns the message for a wrong range. */
  function withRange(change: () => void): string | undefined {
    try {
      change();
      return undefined;
    } catch (error) {
      return messageFor(error, limits);
    }
  }

  function loadTheExample(): void {
    void loadExample()
      .then((file) => addFiles([file]))
      .catch(() => {
        setErrors(['L’exemple n’a pas pu être chargé.']);
      });
  }

  const splitForm = (
    <SplitForm
      id={splitFormId}
      error={splitError}
      onError={setSplitError}
      onSplit={split}
      disabled={!hasPages || busy}
    />
  );
  const dropHint = `dépose-les ici, jusqu’à ${formatNumber(limits.maxFiles)} fichiers`;

  return (
    <div className="organizer">
      <OrganizerHeader alias={alias} />

      <div className="organizer-messages">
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
      </div>

      {hasFiles ? (
        <div className="organizer-work">
          <div className="organizer-sources">
            <SourcePanel
              sources={sources}
              sequence={sequence}
              thumbnails={thumbnails}
              drag={drag}
              busy={busy}
              onAddAll={(sourceId) => {
                session.addSourcePages(sourceId);
              }}
              onAddPage={(sourceId, pageIndex) => {
                session.addSourcePage(sourceId, pageIndex);
                setStatus(`Page ${String(pageIndex + 1)} ajoutée à la fin.`);
              }}
              onAddPages={(sourceId, input) =>
                withRange(() => {
                  session.addSourcePages(sourceId, input);
                })
              }
              onMove={(sourceId, direction) => {
                session.moveSource(sourceId, direction);
              }}
              onRemove={(sourceId) => {
                thumbnails.forget(sourceId);
                session.removeSource(sourceId);
              }}
            />
            <PdfDrop
              size="compact"
              title="Ajouter des PDF"
              hint={dropHint}
              onFiles={(files) => {
                void addFiles(files);
              }}
              disabled={busy}
            />
            <PrivacyNote />
          </div>
          <OutputPanel
            session={session}
            sources={sources}
            sequence={sequence}
            selection={selection}
            thumbnails={thumbnails}
            drag={drag}
            onSelectPages={(input) =>
              withRange(() => {
                session.selectPages(input);
              })
            }
          >
            {splitting && <div className="output-split">{splitForm}</div>}
          </OutputPanel>
        </div>
      ) : (
        <div className="organizer-empty">
          <PdfDrop
            size="large"
            title="Dépose tes PDF ici"
            hint={`ou clique pour les choisir, jusqu’à ${formatNumber(limits.maxFiles)} fichiers`}
            onFiles={(files) => {
              void addFiles(files);
            }}
            disabled={busy}
          />
          <div className="organizer-empty-foot">
            <PrivacyNote />
            <button
              type="button"
              className="outline-button"
              disabled={busy}
              onClick={loadTheExample}
            >
              Essayer avec un exemple
            </button>
          </div>
        </div>
      )}

      <div className="organizer-help">
        <ToolHelp
          steps={preset.steps}
          action={
            <button
              type="button"
              className="outline-button"
              disabled={busy}
              onClick={loadTheExample}
            >
              Essayer avec un exemple
            </button>
          }
          tips={[
            'Les numéros s’écrivent 1-3, 7, 10- : « 10- » va jusqu’à la dernière page.',
            'Clique sur une page pour la choisir ; Maj+clic choisit toutes les pages entre deux clics. Alt + flèches déplacent les pages choisies.',
            'Ctrl+Z annule la dernière modification des pages. Retirer un fichier, en revanche, est définitif.',
            'Les signets, les champs de formulaire et les liens internes ne sont pas toujours conservés.',
            'Les PDF protégés par un mot de passe ne sont pas acceptés.',
            `Jusqu’à ${formatNumber(limits.maxFiles)} fichiers, ${formatNumber(limits.maxFileBytes / MB)} Mo par fichier et ${formatNumber(limits.maxTotalPages)} pages au total.`,
          ]}
        />
      </div>

      {hasFiles && (
        <ActionBar
          summary={`${plural(sequence.length, 'page', 'pages')}, environ ${formatBytes(state.estimatedBytes)}`}
          fileName={session.outputName(preset.suffix)}
          onRename={(name) => {
            session.rename(name);
          }}
          canUndo={state.canUndo}
          canRedo={state.canRedo}
          onUndo={() => {
            session.undo();
          }}
          onRedo={() => {
            session.redo();
          }}
          options={
            <OptionsMenu session={session} hasSelection={!selection.isEmpty} hasPages={hasPages} />
          }
          splitting={splitting}
          onToggleSplit={() => {
            setSplitting(!splitting);
            setSplitError('');
          }}
          primaryLabel={
            splitting
              ? 'Enregistrer les parties'
              : `Enregistrer le PDF de ${plural(sequence.length, 'page', 'pages')}`
          }
          primaryDisabled={!hasPages || busy}
          primaryForm={splitting ? splitFormId : undefined}
          onPrimary={
            splitting
              ? undefined
              : () => {
                  void download(() => session.exportPdf(preset.suffix));
                }
          }
        />
      )}
    </div>
  );
}

function PrivacyNote(): React.JSX.Element {
  return (
    <p className="privacy-note">
      <Icon name="info" size={16} />
      Rien ne quitte ton appareil : les pages sont lues et assemblées dans ce navigateur.
    </p>
  );
}
