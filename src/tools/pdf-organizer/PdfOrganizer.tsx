import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { defineMessages } from '../../app/i18n/translations';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import type { PdfLimits } from '../../engines/pdf/PdfLimits';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { ToolHelp } from '../../ui/ToolHelp';
import { ActionBar } from './ActionBar';
import type { DragControl, DraggedPage } from './dragging';
import { formatFor, type OrganizerFormat } from './format';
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

/** The limits, formatted for the tips: "30", "100", "1,000". */
interface ShownLimits {
  readonly files: string;
  readonly fileMb: string;
  readonly pages: string;
}

const messages = defineMessages({
  en: {
    readingOne: 'Reading the file…',
    readingMany: (count: string) => `Reading ${count} files…`,
    fileAdded: 'file added',
    filesAdded: 'files added',
    creating: 'Creating the file…',
    ready: (name: string) => `Ready: ${name}`,
    exampleFailed: 'The example could not be loaded.',
    pageAdded: (page: number) => `Page ${String(page)} added at the end.`,
    addPdfs: 'Add PDF files',
    dropHint: (max: string) => `drop them here, up to ${max} files`,
    dropTitle: 'Drop your PDF files here',
    dropLargeHint: (max: string) => `or click to choose them, up to ${max} files`,
    tryExample: 'Try with an example',
    tips: (limits: ShownLimits) => [
      'Write page numbers as 1-3, 7, 10-: “10-” goes to the last page.',
      'Click a page to select it; Shift+click selects every page between two clicks. Alt + arrows move the selected pages.',
      'Ctrl+Z undoes the last change to the pages. Removing a file, however, cannot be undone.',
      'Bookmarks, form fields and internal links are not always kept.',
      'Password-protected PDF files are not accepted.',
      `Up to ${limits.files} files, ${limits.fileMb} MB per file and ${limits.pages} pages in all.`,
    ],
    summary: (format: OrganizerFormat, pages: number, bytes: number) =>
      `${format.plural(pages, 'page', 'pages')}, about ${format.bytes(bytes)}`,
    saveParts: 'Save the parts',
    savePdf: (format: OrganizerFormat, pages: number) =>
      `Save the ${format.number(pages)}-page PDF`,
    privacy: 'Nothing leaves your device: the pages are read and put together in this browser.',
    splitWords: { part: 'part', archive: 'split' },
  },
  fr: {
    readingOne: 'Lecture du fichier…',
    readingMany: (count: string) => `Lecture de ${count} fichiers…`,
    fileAdded: 'fichier ajouté',
    filesAdded: 'fichiers ajoutés',
    creating: 'Création du fichier…',
    ready: (name: string) => `C’est prêt : ${name}`,
    exampleFailed: 'L’exemple n’a pas pu être chargé.',
    pageAdded: (page: number) => `Page ${String(page)} ajoutée à la fin.`,
    addPdfs: 'Ajouter des PDF',
    dropHint: (max: string) => `dépose-les ici, jusqu’à ${max} fichiers`,
    dropTitle: 'Dépose tes PDF ici',
    dropLargeHint: (max: string) => `ou clique pour les choisir, jusqu’à ${max} fichiers`,
    tryExample: 'Essayer avec un exemple',
    tips: (limits: ShownLimits) => [
      'Les numéros s’écrivent 1-3, 7, 10- : « 10- » va jusqu’à la dernière page.',
      'Clique sur une page pour la choisir ; Maj+clic choisit toutes les pages entre deux clics. Alt + flèches déplacent les pages choisies.',
      'Ctrl+Z annule la dernière modification des pages. Retirer un fichier, en revanche, est définitif.',
      'Les signets, les champs de formulaire et les liens internes ne sont pas toujours conservés.',
      'Les PDF protégés par un mot de passe ne sont pas acceptés.',
      `Jusqu’à ${limits.files} fichiers, ${limits.fileMb} Mo par fichier et ${limits.pages} pages au total.`,
    ],
    summary: (format: OrganizerFormat, pages: number, bytes: number) =>
      `${format.plural(pages, 'page', 'pages')}, environ ${format.bytes(bytes)}`,
    saveParts: 'Enregistrer les parties',
    savePdf: (format: OrganizerFormat, pages: number) =>
      `Enregistrer le PDF de ${format.plural(pages, 'page', 'pages')}`,
    privacy: 'Rien ne quitte ton appareil : les pages sont lues et assemblées dans ce navigateur.',
    splitWords: { part: 'partie', archive: 'decoupe' },
  },
});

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
  const locale = useLocale();
  const t = messages[locale];
  const format = formatFor(locale);
  const preset = presetFor(alias.preset);
  const suffix = preset.suffix[locale];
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
      setStatus(files.length > 1 ? t.readingMany(format.number(files.length)) : t.readingOne);
      const rejected = await session.addFiles(files);
      const added = files.length - rejected.length;
      setErrors(rejected.map((rejection) => messageFor(rejection.error, limits, locale)));
      setStatus(added > 0 ? `${format.plural(added, t.fileAdded, t.filesAdded)}.` : '');
    },
    [session, limits, locale, t, format],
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
    setStatus(t.creating);
    try {
      const output = await work();
      saveFile(output.bytes, output.name, output.type);
      setStatus(t.ready(output.name));
    } catch (error) {
      setStatus('');
      if (!handleError(error)) {
        setErrors([messageFor(error, limits, locale)]);
      }
    }
  }

  function split(mode: SplitMode): void {
    setSplitError('');
    void download(
      () => session.split(mode, t.splitWords),
      // A wrong range belongs next to its field, not in the general error list.
      (error) => {
        if (!(error instanceof InvalidRangeError)) {
          return false;
        }
        setSplitError(messageFor(error, limits, locale));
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
      return messageFor(error, limits, locale);
    }
  }

  function loadTheExample(): void {
    void loadExample()
      .then((file) => addFiles([file]))
      .catch(() => {
        setErrors([t.exampleFailed]);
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
  const maxFiles = format.number(limits.maxFiles);
  const tryExample = (
    <button type="button" className="outline-button" disabled={busy} onClick={loadTheExample}>
      {t.tryExample}
    </button>
  );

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
                setStatus(t.pageAdded(pageIndex + 1));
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
              title={t.addPdfs}
              hint={t.dropHint(maxFiles)}
              onFiles={(files) => {
                void addFiles(files);
              }}
              disabled={busy}
            />
            <PrivacyNote text={t.privacy} />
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
            title={t.dropTitle}
            hint={t.dropLargeHint(maxFiles)}
            onFiles={(files) => {
              void addFiles(files);
            }}
            disabled={busy}
          />
          <div className="organizer-empty-foot">
            <PrivacyNote text={t.privacy} />
            {tryExample}
          </div>
        </div>
      )}

      <div className="organizer-help">
        <ToolHelp
          steps={preset.steps[locale]}
          action={tryExample}
          tips={t.tips({
            files: maxFiles,
            fileMb: format.number(limits.maxFileBytes / MB),
            pages: format.number(limits.maxTotalPages),
          })}
        />
      </div>

      {hasFiles && (
        <ActionBar
          summary={t.summary(format, sequence.length, state.estimatedBytes)}
          fileName={session.outputName(suffix)}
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
          primaryLabel={splitting ? t.saveParts : t.savePdf(format, sequence.length)}
          primaryDisabled={!hasPages || busy}
          primaryForm={splitting ? splitFormId : undefined}
          onPrimary={
            splitting
              ? undefined
              : () => {
                  void download(() => session.exportPdf(suffix));
                }
          }
        />
      )}
    </div>
  );
}

function PrivacyNote({ text }: { readonly text: string }): React.JSX.Element {
  return (
    <p className="privacy-note">
      <Icon name="info" size={16} />
      {text}
    </p>
  );
}
