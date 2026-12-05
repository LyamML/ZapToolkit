import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { defineMessages } from '../../app/i18n/translations';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import type { PageSequence } from '../../engines/pdf/PageSequence';
import type { PdfLimits } from '../../engines/pdf/PdfLimits';
import { SplitCuts } from '../../engines/pdf/SplitCuts';
import { saveFile } from '../../ui/saveFile';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { ActionPanel, type PanelModel, type SplitModel } from './ActionPanel';
import { PDF_ORGANIZER_ID } from './aliases';
import type { DragControl, DraggedPage } from './dragging';
import { EmptyScreen } from './EmptyScreen';
import { formatFor, type OrganizerFormat } from './format';
import { messageFor } from './messages';
import { MobileBar } from './MobileBar';
import { OrganizerToolbar, type NameFieldProps, type Zoom } from './OrganizerToolbar';
import { PageGrid } from './PageGrid';
import type {
  OrganizerState,
  OutputFile,
  PdfOrganizerSession,
  PlannedPart,
  SplitMode,
} from './PdfOrganizerSession';
import { presetFor } from './presets';
import { DEFAULT_SPLIT, splitModeOf, type SplitSettings } from './splitSettings';
import type { ThumbnailRenderer } from './thumbnails';
import { useFileDrop } from '../../ui/useFileDrop';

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
    toolName: 'Organize PDF',
    readingOne: 'Reading the file…',
    readingMany: (count: string) => `Reading ${count} files…`,
    fileAdded: 'file added',
    filesAdded: 'files added',
    creating: 'Creating the file…',
    ready: (name: string) => `Ready: ${name}`,
    exampleFailed: 'The example could not be loaded.',
    tryExample: 'Try with an example',
    pageAdded: (page: number) => `Page ${String(page)} added at the end.`,
    pageRemoved: (page: number, file: string) =>
      `Page ${String(page)} of ${file} removed. Ctrl+Z to undo.`,
    blankRemoved: 'Blank page removed. Ctrl+Z to undo.',
    pagesRemoved: (count: string) => `${count} pages removed. Ctrl+Z to undo.`,
    allRemoved: 'All pages removed. Ctrl+Z to undo.',
    hint: 'Drag a page to move it, or Alt + arrows',
    splitHint: (count: string) => `Each part becomes a PDF; all ${count} go into one ZIP.`,
    pages: (format: OrganizerFormat, count: number) => format.plural(count, 'page', 'pages'),
    files: (format: OrganizerFormat, count: number) => format.plural(count, 'file', 'files'),
    selected: (format: OrganizerFormat, count: number) => `${format.number(count)} selected`,
    parts: (format: OrganizerFormat, count: number) => format.plural(count, 'part', 'parts'),
    badSize: 'Enter a whole number of pages, 1 or more.',
    tips: (limits: ShownLimits) => [
      'Write page numbers as 1-3, 7, 10-: “10-” goes to the last page.',
      'Click a page to select it; Shift+click selects every page between two clicks. Alt + arrows move the selected pages.',
      'Right-click a page, or press the Menu key, for the actions of that page alone.',
      'Ctrl+Z undoes the last change to the pages. Removing a file, however, cannot be undone.',
      'Bookmarks, form fields and internal links are not always kept.',
      'Password-protected PDF files are not accepted.',
      `Up to ${limits.files} files, ${limits.fileMb} MB per file and ${limits.pages} pages in all.`,
    ],
    savePdf: 'Save the PDF',
    saveParts: 'Save the parts',
    saveZip: (count: string) => `Save ${count} PDFs (ZIP)`,
    splitWords: { part: 'part', archive: 'split' },
  },
  fr: {
    toolName: 'Réorganiser PDF',
    readingOne: 'Lecture du fichier…',
    readingMany: (count: string) => `Lecture de ${count} fichiers…`,
    fileAdded: 'fichier ajouté',
    filesAdded: 'fichiers ajoutés',
    creating: 'Création du fichier…',
    ready: (name: string) => `C’est prêt : ${name}`,
    exampleFailed: 'L’exemple n’a pas pu être chargé.',
    tryExample: 'Essayer avec un exemple',
    pageAdded: (page: number) => `Page ${String(page)} ajoutée à la fin.`,
    pageRemoved: (page: number, file: string) =>
      `Page ${String(page)} de ${file} retirée. Ctrl+Z pour annuler.`,
    blankRemoved: 'Page blanche retirée. Ctrl+Z pour annuler.',
    pagesRemoved: (count: string) => `${count} pages retirées. Ctrl+Z pour annuler.`,
    allRemoved: 'Toutes les pages retirées. Ctrl+Z pour annuler.',
    hint: 'Glisse une page pour la déplacer, ou Alt + flèches',
    splitHint: (count: string) =>
      `Chaque partie devient un PDF ; les ${count} sont réunis dans un ZIP.`,
    pages: (format: OrganizerFormat, count: number) => format.plural(count, 'page', 'pages'),
    files: (format: OrganizerFormat, count: number) => format.plural(count, 'fichier', 'fichiers'),
    selected: (format: OrganizerFormat, count: number) =>
      `${format.number(count)} ${count > 1 ? 'sélectionnées' : 'sélectionnée'}`,
    parts: (format: OrganizerFormat, count: number) => format.plural(count, 'partie', 'parties'),
    badSize: 'Indique un nombre entier de pages, 1 ou plus.',
    tips: (limits: ShownLimits) => [
      'Les numéros s’écrivent 1-3, 7, 10- : « 10- » va jusqu’à la dernière page.',
      'Clique sur une page pour la choisir ; Maj+clic choisit toutes les pages entre deux clics. Alt + flèches déplacent les pages choisies.',
      'Clic droit sur une page, ou la touche Menu, pour les actions de cette page seule.',
      'Ctrl+Z annule la dernière modification des pages. Retirer un fichier, en revanche, est définitif.',
      'Les signets, les champs de formulaire et les liens internes ne sont pas toujours conservés.',
      'Les PDF protégés par un mot de passe ne sont pas acceptés.',
      `Jusqu’à ${limits.files} fichiers, ${limits.fileMb} Mo par fichier et ${limits.pages} pages au total.`,
    ],
    savePdf: 'Enregistrer le PDF',
    saveParts: 'Enregistrer les parties',
    saveZip: (count: string) => `Enregistrer ${count} PDF (ZIP)`,
    splitWords: { part: 'partie', archive: 'decoupe' },
  },
});

type Messages = (typeof messages)['en'];

/** A line under the pages; tied to the pages it describes, it goes once they change. */
interface Notice {
  readonly text: string;
  readonly sequence?: PageSequence;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/** "Page 2 of a.pdf removed.", "3 pages removed."… from the pages before and after. */
function removalText(
  t: Messages,
  format: OrganizerFormat,
  before: OrganizerState,
  after: PageSequence,
): string | undefined {
  const removed = before.sequence.length - after.length;
  if (removed <= 0) {
    return undefined;
  }
  if (after.isEmpty) {
    return t.allRemoved;
  }
  if (removed > 1) {
    return t.pagesRemoved(format.number(removed));
  }
  const kept = new Set(after.pages.map((page) => page.key));
  const page = before.sequence.pages.find((one) => !kept.has(one.key));
  if (page === undefined || page.isBlank) {
    return t.blankRemoved;
  }
  const source = before.sources.find((one) => one.id === page.sourceId);
  return t.pageRemoved(page.pageIndex + 1, source?.name ?? '');
}

/** The parts the split would give, or undefined when its settings are not valid yet. */
function plannedParts(
  session: PdfOrganizerSession,
  settings: SplitSettings,
  t: Messages,
): PlannedPart[] | undefined {
  const mode = splitModeOf(settings);
  if (mode === undefined || session.getState().sequence.isEmpty) {
    return undefined;
  }
  try {
    return session.planSplit(mode, t.splitWords);
  } catch {
    return undefined;
  }
}

/**
 * Organize PDF, version 2 (D-045): the pages of every file in one grid, a toolbar on top,
 * an actions panel on the right; on a phone, a bar at the bottom and drawers.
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

  const [notice, setNotice] = useState<Notice | undefined>(undefined);
  const [errors, setErrors] = useState<string[]>([]);
  const [splitting, setSplitting] = useState(preset.splitFirst);
  const [splitSettings, setSplitSettings] = useState<SplitSettings>(DEFAULT_SPLIT);
  const [splitError, setSplitError] = useState('');
  const [zoom, setZoom] = useState<Zoom>(1);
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

  /** Shows a line tied to the pages as they are now. */
  const tell = useCallback(
    (text: string) => {
      setNotice({ text, sequence: session.getState().sequence });
    },
    [session],
  );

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
      setNotice({
        text: files.length > 1 ? t.readingMany(format.number(files.length)) : t.readingOne,
      });
      const rejected = await session.addFiles(files);
      const added = files.length - rejected.length;
      setErrors(rejected.map((rejection) => messageFor(rejection.error, limits, locale)));
      if (added > 0) {
        tell(`${format.plural(added, t.fileAdded, t.filesAdded)}.`);
      } else {
        setNotice(undefined);
      }
    },
    [session, limits, locale, t, format, tell],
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

  const fileDrop = useFileDrop((files) => {
    void addFiles(files);
  }, busy);

  const removing = useCallback(
    (change: () => void) => {
      const before = session.getState();
      change();
      const text = removalText(t, format, before, session.getState().sequence);
      if (text !== undefined) {
        tell(text);
      }
    },
    [session, t, format, tell],
  );

  /** `handleError` returns true when it has shown the error itself. */
  async function download(
    work: () => Promise<OutputFile>,
    handleError: (error: unknown) => boolean = () => false,
  ): Promise<void> {
    setErrors([]);
    setNotice({ text: t.creating });
    try {
      const output = await work();
      saveFile(output.bytes, output.name, output.type);
      tell(t.ready(output.name));
    } catch (error) {
      setNotice(undefined);
      if (!handleError(error)) {
        setErrors([messageFor(error, limits, locale)]);
      }
    }
  }

  function split(mode: SplitMode): void {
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

  /** Starts saving; false, with the error next to the split settings, when it cannot be made. */
  function save(): boolean {
    setSplitError('');
    if (!splitting) {
      void download(() => session.exportPdf(suffix));
      return true;
    }
    const mode = splitModeOf(splitSettings);
    if (mode === undefined) {
      setSplitError(t.badSize);
      return false;
    }
    // Checked now, not once the work has started: the phone save window stays open on an error.
    try {
      session.planSplit(mode, t.splitWords);
    } catch (error) {
      setSplitError(messageFor(error, limits, locale));
      return false;
    }
    split(mode);
    return true;
  }

  function loadTheExample(): void {
    void loadExample()
      .then((file) => addFiles([file]))
      .catch(() => {
        setErrors([t.exampleFailed]);
      });
  }

  const parts = splitting ? plannedParts(session, splitSettings, t) : undefined;
  const cuts = parts === undefined ? undefined : SplitCuts.fromParts(parts, sequence.length);

  function changeSplit(settings: SplitSettings): void {
    setSplitSettings(settings);
    setSplitError('');
  }

  const splitModel: SplitModel = {
    on: splitting,
    onToggle: () => {
      setSplitting(!splitting);
      setSplitError('');
    },
    settings: splitSettings,
    onChange: changeSplit,
    error: splitError,
    parts,
    drawn: cuts !== undefined,
  };

  const model: PanelModel = {
    session,
    state,
    thumbnails,
    drag,
    removing,
    onSelectPages: (input) => {
      try {
        session.selectPages(input);
        return undefined;
      } catch (error) {
        return messageFor(error, limits, locale);
      }
    },
    onAddPage: (sourceId, pageIndex) => {
      session.addSourcePage(sourceId, pageIndex);
      tell(t.pageAdded(pageIndex + 1));
    },
    onRemoveSource: (sourceId) => {
      thumbnails.forget(sourceId);
      session.removeSource(sourceId);
    },
    onAddFiles: (files) => {
      void addFiles(files);
    },
    split: splitModel,
  };

  const partCount = splitting && parts !== undefined ? parts.length : 0;
  const archive = partCount > 1;
  const fullName = archive ? session.archiveName(t.splitWords) : session.outputName(suffix);
  const extension = archive ? '.zip' : '.pdf';
  const name: NameFieldProps = {
    value: fullName.slice(0, -extension.length),
    extension,
    onRename: (value) => {
      session.rename(value);
    },
  };
  let saveLabel = t.savePdf;
  if (splitting && parts === undefined) {
    saveLabel = t.saveParts;
  } else if (archive) {
    saveLabel = t.saveZip(format.number(partCount));
  }
  const saveDisabled = sequence.isEmpty || busy;

  const counts = [t.pages(format, sequence.length)];
  if (archive) {
    counts.push(t.parts(format, partCount));
  } else {
    counts.push(t.files(format, sources.length));
    if (!selection.isEmpty) {
      counts.push(t.selected(format, selection.size));
    }
  }
  const shownNotice =
    notice !== undefined && (notice.sequence === undefined || notice.sequence === sequence)
      ? notice.text
      : undefined;
  const hint = archive ? t.splitHint(format.number(partCount)) : t.hint;

  // A change refused because the new PDF would be too long (D-029), until the next change.
  const shownErrors =
    state.refusal === undefined ? errors : [...errors, messageFor(state.refusal, limits, locale)];

  const tryExample = (
    <button type="button" className="outline-button" disabled={busy} onClick={loadTheExample}>
      {t.tryExample}
    </button>
  );

  return (
    <div className="organizer">
      <ToolBand
        toolId={PDF_ORGANIZER_ID}
        toolName={t.toolName}
        description={alias.description[locale]}
        icon="file"
        tint="coral"
      />

      {shownErrors.length > 0 && (
        <div role="alert" className="org-errors">
          <ul>
            {shownErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {sources.length === 0 ? (
        <EmptyScreen
          busy={busy}
          status={shownNotice ?? ''}
          onFiles={(files) => {
            void addFiles(files);
          }}
          onExample={loadTheExample}
        />
      ) : (
        <div
          className={`org-work${fileDrop.dragging ? ' is-dragging' : ''}`}
          {...fileDrop.handlers}
        >
          <div className="org-main">
            <OrganizerToolbar
              canUndo={state.canUndo}
              canRedo={state.canRedo}
              onUndo={() => {
                session.undo();
              }}
              onRedo={() => {
                session.redo();
              }}
              zoom={zoom}
              onZoom={setZoom}
              name={name}
              saveLabel={saveLabel}
              saveDisabled={saveDisabled}
              onSave={save}
            />
            <PageGrid
              session={session}
              sources={sources}
              sequence={sequence}
              selection={selection}
              thumbnails={thumbnails}
              drag={drag}
              zoom={zoom}
              parts={cuts === undefined ? undefined : parts}
              // Not over ranges typed out of order: a cut would replace them.
              cutting={splitting && (parts === undefined || cuts !== undefined)}
              onCut={(position) => {
                const current = cuts ?? SplitCuts.none();
                changeSplit({
                  ...splitSettings,
                  kind: 'ranges',
                  ranges: current.toggle(position).toRanges(sequence.length),
                });
              }}
              removing={removing}
            />
            <div className="org-statusbar">
              <p role="status" className="org-status">
                <span className="org-status-count">{counts.join(' · ')}</span>
                {shownNotice !== undefined && (
                  <span className="org-status-text"> {shownNotice}</span>
                )}
              </p>
              {shownNotice === undefined && sequence.length > 1 && (
                <p className="org-hint">{hint}</p>
              )}
            </div>
          </div>
          <ActionPanel model={model} />
          <MobileBar
            model={model}
            name={name}
            saveLabel={saveLabel}
            saveDisabled={saveDisabled}
            onSave={save}
            splitError={splitError}
          />
        </div>
      )}

      <div className="org-help">
        <ToolHelp
          steps={preset.steps[locale]}
          action={tryExample}
          tips={t.tips({
            files: format.number(limits.maxFiles),
            fileMb: format.number(limits.maxFileBytes / MB),
            pages: format.number(limits.maxTotalPages),
          })}
        />
      </div>
    </div>
  );
}
