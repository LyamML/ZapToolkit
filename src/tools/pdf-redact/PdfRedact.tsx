import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { setLeaveGuard } from '../../app/router/router';
import { useToolShell } from '../../app/shell/ToolShellContext';
import type { Rect } from '../../engines/pdf/content/Geometry';
import { EDITOR_LIMITS } from '../../engines/pdf/edit/PdfEditorDocument';
import { redactedName } from '../../engines/pdf/redact/RedactedName';
import { REDACT_LIMITS } from '../../engines/pdf/redact/RedactionPlan';
import type { RedactionProgress } from '../../engines/pdf/redact/RedactionWriter';
import type { TextHit } from '../../engines/pdf/redact/TextSearch';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import type { OpenedDocument } from '../../workers/pdfRedactProtocol';
import { baseName, stepZoom } from '../pdf-editor/editorHelpers';
import { EmptyScreen, type EmptyScreenCopy } from '../pdf-editor/EmptyScreen';
import type { PageFrame, PdfView } from '../pdf-editor/pdfView';
import { PDF_REDACT_ID } from './aliases';
import { ConfirmDialog } from './ConfirmDialog';
import { messages } from './messages';
import { RedactDocBar } from './RedactDocBar';
import { failureOf, type RedactGateway } from './RedactGateway';
import { RedactPageList } from './RedactPageList';
import { EditPanel, ResultPanel } from './RedactPanel';
import {
  REDACT_PAGE_ID,
  RedactStage,
  type HitMark,
  type PageGeometry,
  type StageMode,
} from './RedactStage';
import {
  addZones,
  emptyHistory,
  markSearch,
  newZoneId,
  planOf,
  queryOfSearch,
  redo,
  removeZone,
  touchedOf,
  undo,
  updateZone,
  zoneCounts,
  zonesOfHits,
  type RedactDraft,
} from './redactState';
import {
  confirmLines,
  fileSize,
  openFailureMessage,
  redactFailureText,
  resultLines,
  type RedactFailureText,
} from './redactText';
import type { RedactionOutcomeFile } from './redactTypes';
import { RedactToolBar, type RedactTool } from './RedactToolBar';
import { useRedactKeyboard } from './useRedactKeyboard';
import { useRedactSearch } from './useRedactSearch';
import { wholePage } from './zoneGeometry';

/** The document in view: its frames come from pdf.js, its summary from the worker. */
interface OpenDocument {
  readonly summary: OpenedDocument;
  readonly frames: readonly PageFrame[];
  /** Changes when the pages shown are another file (the result): thumbnails draw again. */
  readonly version: number;
}

/** The new file, with the marks it was made from (the panel names what was searched). */
interface Result {
  readonly file: RedactionOutcomeFile;
  readonly draft: RedactDraft;
  readonly saved: boolean;
}

type Phase = 'edit' | 'running' | 'result';

export interface PdfRedactProps {
  readonly alias: ToolAlias;
  readonly gateway: RedactGateway;
  readonly view: PdfView;
  readonly loadExample: () => Promise<File>;
  readonly initialFiles: readonly File[];
}

function focusSoon(find: () => HTMLElement | null): void {
  window.setTimeout(() => {
    find()?.focus();
  }, 0);
}

function failure(message: string): RedactFailureText {
  return { message, details: [] };
}

/**
 * "Redact a PDF" (spec `pdf-redact.md`, mock-up D-059): the user marks zones and searches
 * texts, then one confirmation; the worker redraws the pages touched as images, strips the
 * document and checks the new file. Nothing is kept in the browser: not the document, not
 * the texts searched.
 */
export function PdfRedact(props: PdfRedactProps): React.JSX.Element {
  const { alias, gateway, view } = props;
  const t = useMessages(messages);
  const locale = useLocale();
  const shell = useToolShell();

  const [doc, setDoc] = useState<OpenDocument | undefined>(undefined);
  const [sourceName, setSourceName] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RedactFailureText | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>('edit');
  const [progress, setProgress] = useState<RedactionProgress | undefined>(undefined);
  const [result, setResult] = useState<Result | undefined>(undefined);
  const [history, setHistory] = useState(emptyHistory);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [tool, setToolState] = useState<RedactTool>('search');
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [manualZoom, setManualZoom] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmFile, setConfirmFile] = useState<File | undefined>(undefined);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const canvasArea = useRef<HTMLDivElement>(null);
  const geometry = useRef<PageGeometry | undefined>(undefined);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const version = useRef(0);

  const draft = history.present;
  const touched = useMemo(() => touchedOf(draft), [draft]);
  const tooMany = touched.length > REDACT_LIMITS.touchedPages;
  const frame = doc?.frames[page];
  const dirty =
    (phase === 'edit' && history.past.length > 0) ||
    (phase === 'result' && result?.saved === false);

  // The first occurrence is shown when none is on the page in view.
  const search = useRedactSearch(
    doc !== undefined && phase === 'edit',
    gateway,
    (hits: readonly TextHit[]) => {
      const first = hits[0];
      if (first !== undefined && !hits.some((hit) => hit.page === page)) {
        setPage(first.page);
      }
    },
  );

  // While a document is open, the sidebar folds into its rail (D-059).
  useEffect(() => {
    shell.requestRail(doc !== undefined);
  }, [doc, shell]);
  useEffect(
    () => () => {
      shell.requestRail(false);
    },
    [shell],
  );

  // Leaving with marks not applied, or a file not saved, asks first.
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    function warn(event: BeforeUnloadEvent): void {
      event.preventDefault();
    }
    window.addEventListener('beforeunload', warn);
    setLeaveGuard(() => window.confirm(t.leaveWarning));
    return () => {
      window.removeEventListener('beforeunload', warn);
      setLeaveGuard(undefined);
    };
  }, [dirty, t]);

  /** Says something to screen readers; emptied first, so that the same words are heard twice. */
  const announce = useCallback((text: string) => {
    setAnnouncement('');
    window.setTimeout(() => {
      setAnnouncement(text);
    }, 50);
  }, []);

  // --- Zoom ---
  const fitScale = useCallback((pageWidth: number | undefined): number => {
    const width = canvasArea.current?.clientWidth ?? 0;
    return width > 0 && pageWidth !== undefined && pageWidth > 0
      ? Math.max(0.25, (width - 48) / pageWidth)
      : 1;
  }, []);
  const pageWidth = frame?.width;
  useEffect(() => {
    if (doc === undefined || manualZoom) {
      return undefined;
    }
    function resized(): void {
      setZoom(Math.min(1, fitScale(pageWidth)));
    }
    window.addEventListener('resize', resized);
    return () => {
      window.removeEventListener('resize', resized);
    };
  }, [doc, manualZoom, pageWidth, fitScale]);

  function changeZoom(by: 1 | -1 | 0): void {
    if (by === 0) {
      setManualZoom(false);
      setZoom(Math.min(1, fitScale(pageWidth)));
      return;
    }
    setManualZoom(true);
    setZoom((current) => stepZoom(current, by));
  }

  // --- Opening ---
  const resetMarks = useCallback(() => {
    setHistory(emptyHistory());
    setSelectedId(undefined);
    search.reset();
    setResult(undefined);
    setPhase('edit');
    setProgress(undefined);
    setPage(0);
    setNotice('');
    // `search.reset` only sets state: its identity does not matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeDocument = useCallback(() => {
    view.close();
    setDoc(undefined);
    resetMarks();
  }, [view, resetMarks]);

  const openFile = useCallback(
    async (file: File) => {
      setError(undefined);
      if (file.size > EDITOR_LIMITS.fileBytes) {
        setError(failure(t.tooLarge));
        return;
      }
      setBusy(true);
      try {
        const bytes = await file.arrayBuffer();
        const summary = await gateway.open(file.name, bytes.slice(0));
        const frames = await view.load(new Uint8Array(bytes));
        resetMarks();
        version.current += 1;
        setDoc({ summary, frames, version: version.current });
        setSourceName(file.name);
        setFileName(baseName(file.name));
        setManualZoom(false);
        window.requestAnimationFrame(() => {
          setZoom(Math.min(1, fitScale(frames[0]?.width)));
        });
        setToolState('search');
        focusSoon(() => searchInput.current);
      } catch (caught) {
        setError(failure(openFailureMessage(t, failureOf(caught), file.name)));
      } finally {
        setBusy(false);
      }
    },
    [gateway, view, t, resetMarks, fitScale],
  );

  const takeFiles = useCallback(
    (files: readonly File[]) => {
      if (files.length > 1) {
        setError(failure(t.severalFiles));
        return;
      }
      const [file] = files;
      if (file === undefined) {
        return;
      }
      if (doc !== undefined && dirty) {
        setConfirmFile(file);
        return;
      }
      void openFile(file);
    },
    [doc, dirty, openFile, t],
  );

  // Files dropped on the home page, or handed over by the editor, opened once.
  const initialOpened = useRef(false);
  useEffect(() => {
    if (!initialOpened.current && props.initialFiles.length > 0) {
      initialOpened.current = true;
      takeFiles(props.initialFiles);
    }
  }, [props.initialFiles, takeFiles]);

  function loadTheExample(): void {
    setBusy(true);
    props.loadExample().then(
      (file) => {
        setBusy(false);
        takeFiles([file]);
      },
      () => {
        setBusy(false);
        setError(failure(t.exampleMissing));
      },
    );
  }

  const fileDrop = useFileDrop((files) => {
    takeFiles(files);
  }, busy);
  const replaceDialog = useModalDialog({
    open: confirmFile !== undefined,
    onClose: () => {
      setConfirmFile(undefined);
    },
  });

  // --- Marks ---
  function hideTicked(): void {
    const { view: shown } = search;
    const zones = zonesOfHits(shown.hits, shown.ticked, draft.zones);
    const kept = queryOfSearch(shown.query, shown.matchCase, shown.hits, shown.ticked);
    setHistory((current) => markSearch(current, zones, kept));
    search.clearFound();
    announce(t.hitsAdded(zones.length));
  }

  function addZone(rect: Rect, onPage = page): void {
    const id = newZoneId();
    setHistory((current) => addZones(current, [{ id, page: onPage, rect }]));
    setSelectedId(id);
    announce(t.zoneAdded);
  }

  function dropZone(id: string): void {
    setHistory((current) => removeZone(current, id));
    setSelectedId(undefined);
    announce(t.zoneRemoved);
  }

  function hidePage(): void {
    const box = geometry.current?.box;
    if (box !== undefined) {
      addZone(wholePage(box));
      announce(t.pageHidden(page + 1));
    }
  }

  function chooseTool(next: RedactTool): void {
    setToolState(next);
    setPanelOpen(next === 'search');
    setNotice(
      next === 'zone' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches
        ? t.hintZoneTouch
        : '',
    );
    if (next === 'search') {
      focusSoon(() => searchInput.current);
    }
  }

  function goToPage(index: number): void {
    if (doc === undefined || index < 0 || index >= doc.frames.length) {
      return;
    }
    setPage(index);
    setSelectedId(undefined);
    setPagesOpen(false);
  }

  // --- Redaction ---
  const askConfirm = useCallback(() => {
    if (touched.length > 0 && !tooMany && phase === 'edit') {
      setConfirmOpen(true);
    }
  }, [touched.length, tooMany, phase]);

  async function run(): Promise<void> {
    if (doc === undefined) {
      return;
    }
    setConfirmOpen(false);
    setError(undefined);
    setPhase('running');
    setProgress(undefined);
    setPanelOpen(true);
    const marks = draft;
    try {
      const file = await gateway.redact(planOf(marks), setProgress);
      let frames = doc.frames;
      try {
        frames = await view.load(file.bytes);
      } catch {
        // The new file is good, only its preview failed: it can still be saved.
      }
      version.current += 1;
      setDoc({ ...doc, frames, version: version.current });
      setResult({ file, draft: marks, saved: false });
      setFileName(baseName(redactedName(sourceName, locale)));
      setSelectedId(undefined);
      setPhase('result');
      announce(t.statusDone(file.pages.length));
    } catch (caught) {
      setError(redactFailureText(t, failureOf(caught)));
      setPhase('edit');
    } finally {
      setProgress(undefined);
    }
  }

  function save(): void {
    if (result === undefined) {
      return;
    }
    const base =
      fileName.trim() === '' ? baseName(redactedName(sourceName, locale)) : fileName.trim();
    // Neither the name nor a copy goes to the recent files (D-059).
    saveFile(result.file.bytes, `${base}.pdf`, 'application/pdf');
    setResult({ ...result, saved: true });
    announce(t.saved);
  }

  /** A7: "Redact something else" starts again from the new file, without zones. */
  async function redactMore(): Promise<void> {
    if (result === undefined || doc === undefined) {
      return;
    }
    setBusy(true);
    try {
      const summary = await gateway.open(
        redactedName(sourceName, locale),
        result.file.bytes.slice().buffer,
      );
      resetMarks();
      setDoc({ ...doc, summary });
      setToolState('search');
      focusSoon(() => searchInput.current);
    } catch (caught) {
      setError(failure(openFailureMessage(t, failureOf(caught), sourceName)));
    } finally {
      setBusy(false);
    }
  }

  // --- Shortcuts (spec § 2.2) ---
  useRedactKeyboard(doc !== undefined && phase !== 'running', {
    find: () => {
      if (phase === 'edit') {
        chooseTool('search');
      }
    },
    tool: (next) => {
      if (phase === 'edit') {
        chooseTool(next);
      }
    },
    undo: () => {
      if (phase === 'edit') {
        setHistory(undo);
      }
    },
    redo: () => {
      if (phase === 'edit') {
        setHistory(redo);
      }
    },
    zoom: changeZoom,
    page: (by) => {
      goToPage(page + by);
    },
    removeSelected: () => {
      if (selectedId !== undefined && phase === 'edit') {
        dropZone(selectedId);
      }
    },
    escape: () => {
      if (selectedId !== undefined) {
        setSelectedId(undefined);
      } else if (tool !== 'select' && phase === 'edit') {
        chooseTool('select');
      }
    },
  });

  // A PDF pasted with Ctrl V, anywhere but in a field.
  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      const files = Array.from(event.clipboardData?.files ?? []);
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA'].includes(target.tagName));
      if (files.length > 0 && !typing && !busy) {
        takeFiles(files);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [busy, takeFiles]);

  const help = (
    <div className="org-help">
      <ToolHelp
        steps={[t.helpStep1, t.helpStep2, t.helpStep3]}
        action={
          <button type="button" className="outline-button" disabled={busy} onClick={loadTheExample}>
            {t.tryExample}
          </button>
        }
        tips={[t.helpTip1, t.helpTip2, t.helpTip3, t.helpTip4]}
      />
    </div>
  );

  const band = (
    <ToolBand
      toolId={PDF_REDACT_ID}
      toolName={t.toolName}
      description={alias.description[locale]}
      icon="redact"
      tint="coral"
    />
  );

  if (doc === undefined || frame === undefined) {
    const copy: EmptyScreenCopy = {
      dropTitle: t.dropTitle,
      dropText: t.dropText,
      choose: t.choose,
      paste: t.paste,
      tryExample: t.tryExample,
      uses: t.uses,
      useList: [
        ['search', t.useSearchTitle, t.useSearchText],
        ['redact', t.useZoneTitle, t.useZoneText],
        ['shield', t.useCheckTitle, t.useCheckText],
      ],
    };
    return (
      <div className="ed ed-is-empty">
        {band}
        {error !== undefined && (
          <div role="alert" className="org-errors">
            <ul>
              <li>{error.message}</li>
            </ul>
          </div>
        )}
        <EmptyScreen
          busy={busy}
          status={busy ? t.opening : ''}
          copy={copy}
          onFiles={takeFiles}
          onExample={loadTheExample}
        />
        {help}
      </div>
    );
  }

  const summary = doc.summary;
  const pageZones = draft.zones.filter((zone) => zone.page === page);
  const counts = new Map(zoneCounts(draft));
  const imagePages = new Set(result?.file.pages.map((entry) => entry.page) ?? []);
  const hitMarks: HitMark[] = search.view.hits
    .filter((hit) => hit.page === page)
    .map((hit) => ({
      id: hit.id,
      rects: hit.rects,
      ticked: search.view.ticked.has(hit.id),
    }));
  const selected = pageZones.find((zone) => zone.id === selectedId);
  const mode: StageMode = phase !== 'edit' ? 'locked' : tool === 'zone' ? 'zone' : 'select';
  const toolLabel = { select: t.select, zone: t.drawZone, search: t.search }[tool];
  const hint = { select: t.hintSelect, zone: t.hintZone, search: t.hintSearch }[tool];
  const running = phase === 'running';
  const finished = phase === 'result' ? result : undefined;
  const lines =
    finished === undefined
      ? undefined
      : resultLines(t, finished.draft, finished.file, summary.pageCount);

  let status: string;
  if (running) {
    status =
      progress === undefined
        ? t.working
        : progress.phase === 'verifying'
          ? t.verifying
          : t.progressPage(Math.min(progress.done + 1, progress.total), progress.total);
  } else if (finished !== undefined) {
    status = t.statusDone(finished.file.pages.length);
  } else {
    status = notice !== '' ? notice : t.statusZones(draft.zones.length, touched.length);
  }

  return (
    <div className="ed rd">
      <div className="ed-frame">
        {band}
        <RedactDocBar
          t={t}
          busy={busy || running}
          done={finished !== undefined}
          canUndo={history.past.length > 0 && phase === 'edit'}
          canRedo={history.future.length > 0 && phase === 'edit'}
          zoom={zoom}
          pageText={t.statusPage(page + 1, summary.pageCount)}
          pageShort={`${String(page + 1)}/${String(summary.pageCount)}`}
          pagesOpen={pagesOpen}
          searchOpen={tool === 'search' && panelOpen}
          searchButton={searchButton}
          fileName={fileName}
          touched={touched.length}
          tooMany={tooMany}
          onFiles={takeFiles}
          onUndo={() => {
            setHistory(undo);
          }}
          onRedo={() => {
            setHistory(redo);
          }}
          onZoom={changeZoom}
          onFit={() => {
            setManualZoom(false);
            setZoom(fitScale(frame.width));
          }}
          onPages={() => {
            setPagesOpen((open) => !open);
          }}
          onSearch={() => {
            chooseTool('search');
          }}
          onFileName={setFileName}
          onRedact={askConfirm}
          onSave={save}
        />

        <RedactToolBar
          t={t}
          tool={tool}
          hint={hint}
          disabled={phase !== 'edit'}
          onChoose={chooseTool}
        />

        {error !== undefined && (
          <div role="alert" className="org-errors ed-errors">
            <ul>
              <li>
                {error.message}
                {error.details.length > 0 && (
                  <ul className="rd-error-details">
                    {error.details.map((detail, index) => (
                      <li key={index}>{detail}</li>
                    ))}
                  </ul>
                )}
              </li>
            </ul>
            <button
              type="button"
              className="icon-button"
              aria-label={t.close}
              onClick={() => {
                setError(undefined);
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        <div
          className={`ed-work${fileDrop.dragging ? ' is-dragging' : ''}`}
          inert={running}
          {...fileDrop.handlers}
        >
          <RedactPageList
            key={doc.version}
            t={t}
            view={view}
            frames={doc.frames}
            page={page}
            open={pagesOpen}
            zones={finished === undefined ? counts : undefined}
            images={imagePages}
            onPage={goToPage}
          />

          <div className="ed-canvas" ref={canvasArea}>
            <RedactStage
              key={`${String(doc.version)}:${String(page)}`}
              view={view}
              page={page}
              scale={zoom}
              frame={frame}
              label={t.pageNumber(page + 1)}
              keysHint={tool === 'zone' ? t.pageKeysZone : t.pageKeysSelect}
              mode={mode}
              zones={finished === undefined ? pageZones : []}
              hits={phase === 'edit' && tool === 'search' ? hitMarks : []}
              selectedId={selectedId}
              zoneLabel={(index) => t.zoneLabel(page + 1, index)}
              removeLabel={t.removeZone}
              onSelect={setSelectedId}
              onAdd={addZone}
              onChange={(id, rect, merge) => {
                setHistory((current) => updateZone(current, id, rect, merge));
              }}
              onRemove={dropZone}
              onGeometry={(next) => {
                geometry.current = next;
              }}
            />
          </div>

          <aside
            className={`ed-panel${panelOpen || running || finished !== undefined ? ' is-open' : ''}`}
            aria-labelledby="rd-panel-title"
          >
            {running ? (
              <>
                <div className="ed-panel-head">
                  <h2 id="rd-panel-title">{t.working}</h2>
                </div>
                <div className="ed-sec">
                  <progress
                    className="rd-progress"
                    aria-label={t.working}
                    max={progress?.phase === 'pages' ? progress.total : undefined}
                    value={progress?.phase === 'pages' ? progress.done : undefined}
                  />
                  <p className="ed-text">{status}</p>
                </div>
              </>
            ) : finished !== undefined && lines !== undefined ? (
              <ResultPanel
                t={t}
                lines={lines}
                name={`${fileName}.pdf`}
                info={t.fileInfo(fileSize(finished.file.bytes.length, locale), summary.pageCount)}
                onMore={() => void redactMore()}
                onSave={save}
                onClose={() => {
                  setPanelOpen(false);
                }}
              />
            ) : (
              <EditPanel
                t={t}
                search={search.view}
                input={searchInput}
                noText={!summary.hasText}
                searchOpen={tool === 'search'}
                draft={draft}
                page={page}
                tooMany={tooMany}
                selected={
                  selected === undefined
                    ? undefined
                    : { label: t.zoneLabel(page + 1, pageZones.indexOf(selected) + 1) }
                }
                onQuery={search.setQuery}
                onMatchCase={search.setMatchCase}
                onTick={search.tick}
                onHitFocus={(hit) => {
                  if (hit.page !== page) {
                    goToPage(hit.page);
                  }
                }}
                onHide={hideTicked}
                onGoToPage={goToPage}
                onHidePage={hidePage}
                onRemoveSelected={() => {
                  if (selectedId !== undefined) {
                    dropZone(selectedId);
                    focusSoon(() => document.getElementById(REDACT_PAGE_ID));
                  }
                }}
                onClose={() => {
                  setPanelOpen(false);
                }}
              />
            )}
          </aside>
        </div>

        <div className="ed-status">
          <span className="ed-desk">{t.statusPage(page + 1, summary.pageCount)}</span>
          <span className="ed-desk">{t.statusZoom(Math.round(zoom * 100))}</span>
          <span className="is-ink">{toolLabel}</span>
          <span className="push">{status}</span>
          <p className="visually-hidden" role="status" aria-live="polite">
            {announcement}
          </p>
        </div>

        <div className="m-bottom ed-phone-bar">
          {finished !== undefined ? (
            <button type="button" className="btn btn-accent" onClick={save}>
              <Icon name="download" size={18} />
              {t.save}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-ghost"
                aria-pressed={tool === 'zone'}
                disabled={running}
                onClick={() => {
                  chooseTool(tool === 'zone' ? 'select' : 'zone');
                }}
              >
                <Icon name="redact" size={18} />
                {t.zone}
              </button>
              <button
                type="button"
                className="btn btn-ink"
                disabled={touched.length === 0 || tooMany || running}
                onClick={askConfirm}
              >
                {tooMany
                  ? t.redactTooMany(REDACT_LIMITS.touchedPages)
                  : t.redactButton(touched.length)}
              </button>
            </>
          )}
        </div>
      </div>

      {confirmOpen && (
        <ConfirmDialog
          t={t}
          pages={touched.length}
          lines={confirmLines(t, draft, summary)}
          onCancel={() => {
            setConfirmOpen(false);
          }}
          onConfirm={() => void run()}
        />
      )}

      {confirmFile !== undefined && (
        <dialog ref={replaceDialog} className="ed-modal" aria-labelledby="rd-replace-title">
          <h2 id="rd-replace-title">{t.replaceDocument}</h2>
          <div className="ed-modal-foot">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setConfirmFile(undefined);
              }}
            >
              {t.cancel}
            </button>
            <button
              type="button"
              className="btn btn-ink"
              onClick={() => {
                const file = confirmFile;
                setConfirmFile(undefined);
                closeDocument();
                void openFile(file);
              }}
            >
              {t.replaceDocumentConfirm}
            </button>
          </div>
        </dialog>
      )}
      {help}
    </div>
  );
}
