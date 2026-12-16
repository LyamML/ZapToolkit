import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { Point, Rect } from '../../engines/pdf/content/Geometry';
import type {
  Edit,
  FontSelection,
  ReplaceEdit,
  TextStyle,
  WhiteoutEdit,
} from '../../engines/pdf/edit/EditPlan';
import { alignedStart } from '../../engines/pdf/edit/LineAlignment';
import {
  EDITOR_LIMITS,
  type DocumentSummary,
  type EditorWord,
  type PageText,
} from '../../engines/pdf/edit/PdfEditorDocument';
import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { fileHandoff } from '../../app/handoff/FileHandoff';
import { navigate, setLeaveGuard } from '../../app/router/router';
import { useToolShell } from '../../app/shell/ToolShellContext';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import { PDF_EDITOR_ID, presetOf, type EditorToolName } from './aliases';
import { DocBar } from './DocBar';
import {
  annotationAtCentre,
  areaHighlight,
  centreOf,
  imageAt,
  inkAnnotation,
  KEY_WHITEOUT,
  markAnnotation,
  noteAt,
  shapeAnnotation,
  textOriginAt,
  whiteoutEdit,
} from './editFactory';
import { EditorPanel, PANEL_TITLE_ID } from './EditorPanel';
import { failureOf, type EditorGateway } from './EditorGateway';
import {
  baseName,
  bytesOfDataUrl,
  gestureOf,
  isTyping,
  pngSize,
  sampleColour,
  stepZoom,
  toolButton,
} from './editorHelpers';
import {
  addEdit,
  changeCount,
  clearFields,
  emptyHistory,
  isDirty,
  markSaved,
  redo,
  removeEdit,
  setField,
  setFlatten,
  undo,
  updateEdit,
  type EditorHistory,
} from './editorState';
import { openFailureMessage, remnantsMessage, saveFailureMessage, toolHint } from './editorText';
import type {
  AnnotateSettings,
  ImageInfo,
  PendingImage,
  ReplaceDraft,
  SearchState,
  TextDraft,
} from './editorTypes';
import {
  centredRect,
  DEFAULT_TEXT_STYLE,
  defaultFont,
  dragRect,
  editAt,
  isFilled,
  moveEdit,
  newEditId,
  quadsUnder,
  screenFont,
  textWidth,
  wordAt,
  wordStep,
} from './editTools';
import { EmptyScreen } from './EmptyScreen';
import type { ViewTransform } from './geometry';
import { ImageFileError, readImageFile, type PngEncoder } from './imageFiles';
import { messages, type EditorMessages } from './messages';
import { FieldValues, ObjectLayer, ReplaceInline, TextDraftInline } from './PageOverlays';
import { PageList } from './PageList';
import { PAGE_ID, PageStage } from './PageStage';
import {
  replacementAt,
  replaceOverflow,
  replaceRun,
  runAnchor,
  runExtent,
  runText,
} from './replaceText';
import type { PageFrame, PdfView } from './pdfView';
import { SearchBar } from './SearchBar';
import { SignatureDialog } from './SignatureDialog';
import type { SignatureStore } from './SignatureStore';
import { StatusLine, type Notice } from './StatusLine';
import { ToolBar, ToolButtons } from './ToolBar';
import { useEditorKeyboard } from './useEditorKeyboard';

interface OpenDocument {
  /** File name without `.pdf`. */
  readonly name: string;
  readonly summary: DocumentSummary;
  readonly frames: readonly PageFrame[];
}

/** The text of a page the worker could not read: nothing to replace. */
const EMPTY_PAGE_TEXT: PageText = {
  words: [],
  lines: [],
  pageBox: { x0: 0, y0: 0, x1: 0, y1: 0 },
  scanned: false,
};

/** How the zoom follows the window: as at opening, the width of the page, or as chosen. */
type ZoomMode = 'opening' | 'fit' | 'manual';

const ARROW_STEPS: Readonly<Record<string, 1 | -1>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Marks of text, walked word by word from the keyboard like "Replace text". The highlighter
 * is free (any area of the page): from the keyboard it places a band to move.
 */
function marksText(tool: EditorToolName, annotate: AnnotateSettings): boolean {
  return tool === 'annotate' && (annotate.tool === 'underline' || annotate.tool === 'strike');
}

function toolLabel(t: EditorMessages, tool: EditorToolName, annotate: AnnotateSettings): string {
  if (tool !== 'annotate') {
    return t[tool];
  }
  const names = {
    highlight: t.highlight,
    underline: t.underline,
    strike: t.strike,
    ink: t.drawTool,
    shape: t.shape,
    note: t.comment,
  } as const;
  return `${t.annotate}, ${names[annotate.tool]}`;
}

/**
 * Gives the focus to an element once React has drawn it, unless something else took the
 * focus in between (Ctrl F pressed right after Escape keeps the search field).
 */
function focusSoon(find: () => HTMLElement | null): void {
  const before = document.activeElement;
  window.setTimeout(() => {
    const now = document.activeElement;
    if (now !== before && now !== null && now !== document.body) {
      return;
    }
    find()?.focus();
  }, 0);
}

export interface PdfEditorProps {
  readonly alias: ToolAlias;
  readonly gateway: EditorGateway;
  readonly view: PdfView;
  readonly signatures: SignatureStore;
  readonly toPng: PngEncoder;
  readonly loadExample: () => Promise<File>;
  readonly initialFiles: readonly File[];
}

/**
 * "Edit a PDF" (spec `pdf-editor.md`, mock-up D-059): one PDF at a time, its pages drawn
 * by pdf.js, the edits kept as a plan the worker writes in one go when saving.
 */
export function PdfEditor(props: PdfEditorProps): React.JSX.Element {
  const { alias, gateway, view, signatures } = props;
  const t = useMessages(messages);
  const locale = useLocale();
  const shell = useToolShell();
  const preset = presetOf(alias.slug);
  const initialFlatten = preset === 'flatten';
  const startTool: EditorToolName = preset === 'flatten' ? 'fill' : preset;

  const [doc, setDoc] = useState<OpenDocument | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [zoomMode, setZoomMode] = useState<ZoomMode>('opening');
  const [tool, setToolState] = useState<EditorToolName>(startTool);
  const [history, setHistory] = useState<EditorHistory>(() => emptyHistory(initialFlatten));
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [texts, setTexts] = useState<Readonly<Record<number, PageText>>>({});
  const [replace, setReplace] = useState<ReplaceDraft | undefined>(undefined);
  const [replaceBlocked, setReplaceBlocked] = useState(false);
  const [cursorWordId, setCursorWordId] = useState<string | undefined>(undefined);
  const [textDraft, setTextDraft] = useState<TextDraft | undefined>(undefined);
  const [textStyle, setTextStyle] = useState<TextStyle>({
    ...DEFAULT_TEXT_STYLE,
    font: { kind: 'zap', family: 'sans', bold: false, italic: false },
  });
  const [annotate, setAnnotate] = useState<AnnotateSettings>({
    tool: 'highlight',
    shape: 'square',
    colour: '#ffd500',
    opacity: 0.5,
    width: 2,
  });
  const [pending, setPending] = useState<PendingImage | undefined>(undefined);
  const [imageError, setImageError] = useState('');
  const [signOpen, setSignOpen] = useState(false);
  const [signOrigin, setSignOrigin] = useState<HTMLElement | null>(null);
  const [savedSignature, setSavedSignature] = useState<string | undefined>(() => signatures.get());
  const [search, setSearch] = useState<SearchState | undefined>(undefined);
  const [confirmFile, setConfirmFile] = useState<File | undefined>(undefined);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [notice, setNotice] = useState<Notice | undefined>(undefined);
  const [announcement, setAnnouncement] = useState('');

  const canvasArea = useRef<HTMLDivElement>(null);
  const drawn = useRef<{ canvas: HTMLCanvasElement | null; transform: ViewTransform | undefined }>({
    canvas: null,
    transform: undefined,
  });
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  /** The next change of the history keeps the message of the status line (it comes with it). */
  const keepNotice = useRef(false);
  const imageInfos = useRef(new WeakMap<Uint8Array, ImageInfo>());

  const plan = history.present;
  const frame = doc?.frames[page];
  const pageText = texts[page];
  const words = useMemo(() => pageText?.words ?? [], [pageText]);
  const pageEdits = useMemo(
    () => plan.edits.filter((edit) => edit.page === page),
    [plan.edits, page],
  );
  const selected = plan.edits.find((edit) => edit.id === selectedId);
  const cursorWord = words.find((word) => word.id === cursorWordId);
  const dirty = isDirty(history);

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

  // A18: leaving with unsaved changes asks first, in the site and when closing the tab.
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

  // The message of the status line lasts until the next change, then the count comes back.
  useEffect(() => {
    if (keepNotice.current) {
      keepNotice.current = false;
    } else {
      setNotice(undefined);
    }
  }, [history]);

  /** Shows a message in the status line and says it to screen readers. */
  const tell = useCallback(
    (text: string, options: { warning?: boolean; withChange?: boolean } = {}) => {
      setNotice({ text, warning: options.warning === true });
      if (options.withChange === true) {
        keepNotice.current = true;
      }
      // Emptied first, so that the same words said twice are heard twice.
      setAnnouncement('');
      window.setTimeout(() => {
        setAnnouncement(text);
      }, 50);
    },
    [],
  );

  // The words of the page in view, read once by the worker.
  useEffect(() => {
    if (doc === undefined || texts[page] !== undefined) {
      return;
    }
    let current = true;
    gateway.words(page).then(
      (text) => {
        if (current) {
          setTexts((known) => ({ ...known, [page]: text }));
        }
      },
      () => {
        if (current) {
          setTexts((known) => ({ ...known, [page]: EMPTY_PAGE_TEXT }));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [doc, page, texts, gateway]);

  /** The zoom that shows the whole width of a page in the work area. */
  const fitScale = useCallback((pageWidth: number | undefined): number => {
    const width = canvasArea.current?.clientWidth ?? 0;
    return width > 0 && pageWidth !== undefined && pageWidth > 0
      ? Math.max(0.25, (width - 48) / pageWidth)
      : 1;
  }, []);

  const zoomFor = useCallback(
    (mode: ZoomMode, pageWidth: number | undefined): number =>
      mode === 'fit' ? fitScale(pageWidth) : Math.min(1, fitScale(pageWidth)),
    [fitScale],
  );

  // A zoom that follows the window is worked out again when the window changes.
  const pageWidth = frame?.width;
  useEffect(() => {
    if (doc === undefined || zoomMode === 'manual') {
      return undefined;
    }
    function resized(): void {
      setZoom(zoomFor(zoomMode, pageWidth));
    }
    window.addEventListener('resize', resized);
    return () => {
      window.removeEventListener('resize', resized);
    };
  }, [doc, zoomMode, pageWidth, zoomFor]);

  function changeZoom(by: 1 | -1 | 0): void {
    if (by === 0) {
      setZoomMode('opening');
      setZoom(zoomFor('opening', pageWidth));
      return;
    }
    setZoomMode('manual');
    setZoom((current) => stepZoom(current, by));
  }

  function clearWork(): void {
    setReplace(undefined);
    setReplaceBlocked(false);
    setTextDraft(undefined);
    setSelectedId(undefined);
    setCursorWordId(undefined);
  }

  function openSignature(): void {
    setSignOrigin(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setSignOpen(true);
  }

  function setTool(next: EditorToolName): void {
    setToolState(next);
    clearWork();
    setImageError('');
    if (next !== 'image' && next !== 'signature') {
      setPending(undefined);
    }
    if (next === 'signature') {
      openSignature();
    }
  }

  function chooseTool(next: EditorToolName): void {
    setTool(next);
    setToolsOpen(false);
    setPanelOpen(next !== 'select');
  }

  function goToPage(index: number): void {
    if (doc === undefined || index < 0 || index >= doc.frames.length) {
      return;
    }
    setPage(index);
    clearWork();
    setPagesOpen(false);
  }

  const closeDocument = useCallback(() => {
    view.close();
    setDoc(undefined);
    setTexts({});
    setHistory(emptyHistory(initialFlatten));
    setSelectedId(undefined);
    setReplace(undefined);
    setTextDraft(undefined);
    setSearch(undefined);
  }, [view, initialFlatten]);

  const openFile = useCallback(
    async (file: File) => {
      setError('');
      if (file.size > EDITOR_LIMITS.fileBytes) {
        setError(t.tooLarge);
        return;
      }
      setBusy(true);
      try {
        const bytes = await file.arrayBuffer();
        const summary = await gateway.open(file.name, bytes.slice(0));
        const frames = await view.load(new Uint8Array(bytes));
        setDoc({ name: baseName(file.name), summary, frames });
        // At opening: 100 %, or less when the page is wider than the work area.
        setZoomMode('opening');
        window.requestAnimationFrame(() => {
          setZoom(Math.min(1, fitScale(frames[0]?.width)));
        });
        setFileName(baseName(file.name));
        setTextStyle((style) => ({ ...style, font: defaultFont(summary.fonts) }));
        setTexts({});
        setPage(0);
        setHistory(emptyHistory(initialFlatten));
        setReplace(undefined);
        setReplaceBlocked(false);
        setTextDraft(undefined);
        setSelectedId(undefined);
        setCursorWordId(undefined);
        setSearch(undefined);
        setNotice(undefined);
        setToolState(startTool);
        if (startTool === 'signature') {
          openSignature();
        }
      } catch (caught) {
        setError(openFailureMessage(t, failureOf(caught), file.name));
      } finally {
        setBusy(false);
      }
    },
    [gateway, view, t, initialFlatten, startTool, fitScale],
  );

  const takeFiles = useCallback(
    (files: readonly File[]) => {
      if (files.length > 1) {
        setError(t.severalFiles);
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

  // Files dropped on the home page, opened once.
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
        setError(t.exampleMissing);
      },
    );
  }

  const change = useCallback((next: (history: EditorHistory) => EditorHistory) => {
    setHistory((current) => next(current));
  }, []);

  function add(edit: Edit, select = true): void {
    change((current) => addEdit(current, edit));
    if (select) {
      setSelectedId(edit.id);
    }
  }

  function duplicate(id: string): void {
    const edit = plan.edits.find((candidate) => candidate.id === id);
    if (edit === undefined || edit.kind === 'replace') {
      return;
    }
    add({ ...moveEdit(edit, 12, -12), id: newEditId(edit.kind) });
  }

  function remove(id: string): void {
    change((current) => removeEdit(current, id));
    if (selectedId === id) {
      setSelectedId(undefined);
    }
  }

  function moved(id: string, dx: number, dy: number, merge = false): void {
    const edit = plan.edits.find((candidate) => candidate.id === id);
    if (edit !== undefined && edit.kind !== 'replace') {
      change((current) => updateEdit(current, moveEdit(edit, dx, dy), merge));
    }
  }

  /** Puts the focus on an object of the page, once it is drawn. */
  function focusObject(id: string): void {
    focusSoon(() => document.querySelector<HTMLElement>(`[data-edit="${id}"]`));
  }

  // --- Replace text (spec § 2, A1) ---
  function checkReplace(draft: ReplaceDraft): void {
    gateway.check(draft.style.font, draft.text).then(
      (check) => {
        setReplace((current) =>
          current !== undefined &&
          current.text === draft.text &&
          current.style.font === draft.style.font
            ? { ...current, check }
            : current,
        );
      },
      (caught: unknown) => {
        // A check overtaken by the next key typed is not a failure: its answer is on its way.
        if (failureOf(caught)?.code === 'superseded') {
          return;
        }
        setReplace((current) =>
          current === undefined
            ? current
            : { ...current, check: { kind: 'impossible', missing: [] } },
        );
        setError(t.fontNotLoaded);
      },
    );
  }

  /**
   * Opens "Replace text" on a word (D-062): its whole run of line in the field, the word
   * selected; or, when the word was replaced before, that replacement, to change it.
   * `picked` are the words of a search result.
   */
  function startReplace(word: EditorWord | undefined, picked?: readonly EditorWord[]): void {
    if (pageText?.scanned === true && word === undefined) {
      setPanelOpen(true);
      return;
    }
    if (word === undefined) {
      return;
    }
    const replaced = replacementAt(plan.edits, page, picked ?? [word]);
    if (replaced !== undefined) {
      reopenReplace(replaced);
      return;
    }
    if (!word.replaceable) {
      // E6: the panel says so and offers whiteout.
      setReplace(undefined);
      setReplaceBlocked(true);
      setPanelOpen(true);
      tell(t.notReplaceable);
      return;
    }
    const taken = new Set(
      words
        .filter((other) => replacementAt(plan.edits, page, [other]) !== undefined)
        .map((other) => other.id),
    );
    const run = replaceRun(words, picked ?? [word], taken);
    const first = run[0] ?? word;
    const { text, selection } = runText(run, picked ?? [word]);
    const extent = runExtent(run);
    openDraft({
      page,
      wordIds: run.map((candidate) => candidate.id),
      original: text,
      text,
      initial: text,
      selection,
      style: {
        font: { kind: 'document', fontKey: first.fontKey },
        size: first.size,
        colour: first.fill,
      },
      check: undefined,
      origin: extent.origin,
      angle: extent.angle,
      anchor: pageText === undefined ? undefined : runAnchor(run, pageText.lines, pageText.pageBox),
      editId: undefined,
    });
  }

  /** Opens a replacement made before with its own text, to change it (D-062 § 2). */
  function reopenReplace(edit: ReplaceEdit): void {
    const covered = words.filter((candidate) =>
      candidate.glyphIds.some((id) => edit.glyphIds.includes(id)),
    );
    openDraft({
      page: edit.page,
      wordIds: covered.map((candidate) => candidate.id),
      original: runText(covered, []).text,
      text: edit.text,
      initial: edit.text,
      selection: { start: 0, end: edit.text.length },
      style: edit.style,
      check: undefined,
      origin: edit.origin,
      angle: edit.angle,
      anchor: edit.anchor,
      editId: edit.id,
    });
  }

  /** The replacement whose new text is under a point, where no old word is left. */
  function replacedAt(point: Point): ReplaceEdit | undefined {
    const edit = editAt(
      pageEdits.filter((candidate) => candidate.kind === 'replace'),
      page,
      point,
      words,
    );
    return edit?.kind === 'replace' ? edit : undefined;
  }

  function openDraft(draft: ReplaceDraft): void {
    setReplace(draft);
    setReplaceBlocked(false);
    setSelectedId(undefined);
    setPanelOpen(true);
    checkReplace(draft);
  }

  function replaceWords(draft: ReplaceDraft): EditorWord[] {
    return words.filter((word) => draft.wordIds.includes(word.id));
  }

  function editReplace(
    change: Partial<Pick<ReplaceDraft, 'text'>> & { font?: FontSelection },
  ): void {
    if (replace === undefined) {
      return;
    }
    const draft: ReplaceDraft = {
      ...replace,
      text: change.text ?? replace.text,
      style: change.font === undefined ? replace.style : { ...replace.style, font: change.font },
      check: undefined,
    };
    setReplace(draft);
    checkReplace(draft);
  }

  function confirmReplace(): void {
    const draft = replace;
    if (draft?.check === undefined || draft.check.kind === 'impossible') {
      return;
    }
    const chosen = replaceWords(draft);
    if (chosen.length === 0) {
      return;
    }
    const check = draft.check;
    const font: FontSelection =
      check.kind === 'zap'
        ? { kind: 'zap', family: check.family, bold: check.bold, italic: check.italic }
        : draft.style.font;
    const known = plan.edits.find((edit) => edit.id === draft.editId);
    if (known?.kind === 'replace' && draft.text === draft.original) {
      // Back to the text of the document: the replacement goes, Ctrl Z brings it back.
      change((current) => removeEdit(current, known.id));
    } else if (known?.kind === 'replace') {
      change((current) =>
        updateEdit(current, { ...known, text: draft.text, style: { ...draft.style, font } }),
      );
    } else {
      add(
        {
          kind: 'replace',
          id: newEditId('replace'),
          page: draft.page,
          glyphIds: chosen.flatMap((word) => word.glyphIds),
          text: draft.text,
          origin: draft.origin,
          angle: draft.angle,
          style: { ...draft.style, font },
          ...(draft.anchor === undefined ? {} : { anchor: draft.anchor }),
        },
        false,
      );
    }
    setReplace(undefined);
    tell(t.replaced, { withChange: true });
    focusSoon(() => toolButton(tool));
  }

  const missing = useMemo(
    () =>
      replace?.check?.kind === 'zap' && replace.check.reason === 'missing-glyph'
        ? replace.check.missing
        : [],
    [replace],
  );

  // A4: the panel says when the new text runs over a word beside it or off the page.
  const fonts = doc?.summary.fonts;
  const overflow = useMemo(() => {
    if (replace === undefined || fonts === undefined || pageText === undefined) {
      return undefined;
    }
    const check = replace.check;
    const font = screenFont(
      check?.kind === 'zap'
        ? { kind: 'zap', family: check.family, bold: check.bold, italic: check.italic }
        : replace.style.font,
      fonts,
    );
    const width = textWidth(replace.text, replace.style.size, font.family, font.bold);
    return replaceOverflow(
      words,
      words.filter((word) => replace.wordIds.includes(word.id)),
      alignedStart(replace.origin, replace.angle, replace.anchor, width),
      width,
      pageText.pageBox,
    );
  }, [replace, words, fonts, pageText]);

  // --- Images and signatures (A6, A7) ---
  function chooseImage(file: File): void {
    setImageError('');
    readImageFile(file, props.toPng).then(
      (image) => {
        imageInfos.current.set(image.bytes, {
          name: image.name,
          width: image.width,
          height: image.height,
        });
        if (selected?.kind === 'image' && !selected.signature) {
          change((current) =>
            updateEdit(current, { ...selected, bytes: image.bytes, format: image.format }),
          );
        } else {
          setPending({ ...image, signature: false });
        }
      },
      (caught: unknown) => {
        const reason = caught instanceof ImageFileError ? caught.reason : 'not-an-image';
        setImageError(
          reason === 'too-large'
            ? t.imageTooLarge
            : reason === 'too-many-pixels'
              ? t.imageTooManyPixels
              : t.notAnImage,
        );
      },
    );
  }

  function place(point: Point): void {
    if (pending === undefined || frame === undefined) {
      return;
    }
    add(imageAt(pending, frame, page, point));
    setPending(undefined);
  }

  function placeSignature(png: string, keep: boolean): void {
    if (keep && png !== savedSignature) {
      if (signatures.keep(png)) {
        setSavedSignature(signatures.get());
      } else {
        tell(t.signatureNotKept, { warning: true });
      }
    }
    const bytes = bytesOfDataUrl(png);
    const size = pngSize(bytes);
    setPending({
      name: 'signature.png',
      format: 'png',
      bytes,
      width: size.width,
      height: size.height,
      signature: true,
    });
    setSignOpen(false);
    setToolState('signature');
    // The page takes the focus: a click, or Enter, places the signature.
    focusSoon(() => document.getElementById(PAGE_ID));
  }

  function pageBackground(edit: WhiteoutEdit): void {
    const colour = sampleColour(drawn.current.canvas, drawn.current.transform, edit.rect);
    change((current) => updateEdit(current, { ...edit, colour }));
  }

  // --- Pointer on the page ---
  function press(point: Point): void {
    switch (tool) {
      case 'select': {
        const edit = editAt(pageEdits, page, point, words);
        setSelectedId(edit?.id);
        if (edit !== undefined) {
          setPanelOpen(true);
        }
        break;
      }
      case 'replace':
        if (replace === undefined) {
          const word = wordAt(words, point);
          // A replaced text that grew past its old words is still found by its new text.
          const replaced = word === undefined ? replacedAt(point) : undefined;
          if (replaced === undefined) {
            startReplace(word);
          } else {
            reopenReplace(replaced);
          }
        }
        break;
      case 'addText':
        if (textDraft !== undefined) {
          // A click beside the text being typed ends it.
          commitTextDraft();
        } else {
          setTextDraft({ page, origin: textOriginAt(point, textStyle), text: '' });
        }
        break;
      case 'image':
      case 'signature':
        if (pending !== undefined) {
          place(point);
        } else {
          const edit = editAt(pageEdits, page, point, words);
          setSelectedId(edit?.kind === 'image' ? edit.id : undefined);
        }
        break;
      case 'annotate':
        if (annotate.tool === 'note') {
          add(noteAt(page, point, annotate.colour));
          setPanelOpen(true);
        }
        break;
      case 'whiteout':
      case 'fill':
        break;
    }
  }

  function doublePress(point: Point): void {
    if (tool !== 'select') {
      return;
    }
    const word = wordAt(words, point);
    const replaced = word === undefined ? replacedAt(point) : undefined;
    if (word !== undefined || replaced !== undefined) {
      setToolState('replace');
      if (replaced === undefined) {
        startReplace(word);
      } else {
        reopenReplace(replaced);
      }
    }
  }

  function addWhiteout(rect: Rect): WhiteoutEdit | undefined {
    const edit = whiteoutEdit(
      page,
      rect,
      sampleColour(drawn.current.canvas, drawn.current.transform, rect),
    );
    if (edit !== undefined) {
      add(edit);
      setPanelOpen(true);
    }
    return edit;
  }

  function dragged(from: Point, to: Point): void {
    if (tool === 'whiteout') {
      addWhiteout(dragRect(from, to, 0));
      return;
    }
    if (tool !== 'annotate') {
      return;
    }
    const edit =
      annotate.tool === 'shape'
        ? shapeAnnotation(annotate, page, from, to)
        : annotate.tool === 'highlight'
          ? areaHighlight(annotate, page, from, to)
          : markAnnotation(annotate, page, quadsUnder(words, dragRect(from, to, 0)));
    if (edit !== undefined) {
      add(edit, false);
    }
  }

  function inked(points: readonly Point[]): void {
    const edit = tool === 'annotate' ? inkAnnotation(annotate, page, points) : undefined;
    if (edit !== undefined && annotate.tool === 'ink') {
      add(edit, false);
    }
  }

  function commitTextDraft(): void {
    const draft = textDraft;
    setTextDraft(undefined);
    if (draft === undefined || draft.text.trim() === '') {
      return;
    }
    add({
      kind: 'text',
      id: newEditId('text'),
      page: draft.page,
      origin: draft.origin,
      text: draft.text,
      style: textStyle,
    });
    setPanelOpen(true);
  }

  // --- Keyboard on the page (spec § 5: every tool works without a pointer) ---
  const walksWords = tool === 'replace' || marksText(tool, annotate);

  function placeFromKeyboard(): void {
    if (frame === undefined) {
      return;
    }
    const centre = centreOf(frame);
    switch (tool) {
      case 'replace':
        if (cursorWord !== undefined) {
          startReplace(cursorWord);
        } else if (pageText?.scanned === true) {
          setPanelOpen(true);
        }
        return;
      case 'addText':
        setTextDraft({
          page,
          origin: textOriginAt({ x: centre.x - 60, y: centre.y }, textStyle),
          text: '',
        });
        return;
      case 'image':
      case 'signature':
        if (pending !== undefined) {
          const edit = imageAt(pending, frame, page, centre);
          add(edit);
          setPending(undefined);
          focusObject(edit.id);
        } else if (tool === 'signature') {
          openSignature();
        } else {
          setPanelOpen(true);
          document.querySelector<HTMLInputElement>('.ed-image-choose input')?.click();
        }
        return;
      case 'whiteout': {
        const edit = addWhiteout(
          centredRect(frame.width, frame.height, KEY_WHITEOUT.width, KEY_WHITEOUT.height),
        );
        if (edit !== undefined) {
          focusObject(edit.id);
        }
        return;
      }
      case 'annotate': {
        const edit = annotationAtCentre(annotate, page, frame, cursorWord?.box);
        if (edit !== undefined) {
          add(edit);
          setPanelOpen(true);
          focusObject(edit.id);
        }
        return;
      }
      case 'fill':
        setPanelOpen(true);
        focusSoon(() => document.getElementById('ed-field-0'));
        return;
      case 'select':
        return;
    }
  }

  function pageKey(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.target !== event.currentTarget) {
      return;
    }
    const step = ARROW_STEPS[event.key];
    if (walksWords && step !== undefined && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      setCursorWordId(wordStep(words, cursorWord, step)?.id);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      placeFromKeyboard();
    }
  }

  // --- Search (Ctrl F) ---
  function openSearch(): void {
    // Drawn at once, so the field takes the focus in the same key press.
    flushSync(() => {
      setSearch((current) => current ?? { query: '', matches: [], index: 0 });
    });
    searchInput.current?.focus();
    searchInput.current?.select();
  }

  function closeSearch(): void {
    setSearch(undefined);
    searchButton.current?.focus();
  }

  function runSearch(query: string): void {
    setSearch({ query, matches: [], index: 0 });
    if (query.trim() === '') {
      return;
    }
    gateway.search(query).then(
      (matches) => {
        setSearch((current) => (current?.query === query ? { query, matches, index: 0 } : current));
        const first = matches[0];
        if (first !== undefined) {
          setPage(first.page);
        }
      },
      () => undefined,
    );
  }

  function stepSearch(by: number): void {
    if (search === undefined || search.matches.length === 0) {
      return;
    }
    const index = (search.index + by + search.matches.length) % search.matches.length;
    setSearch({ ...search, index });
    const match = search.matches[index];
    if (match !== undefined) {
      setPage(match.page);
    }
  }

  const currentMatch = search?.matches[search.index];
  const marked = useMemo(() => {
    const ids = new Set<string>();
    if (replace?.page === page) {
      replace.wordIds.forEach((id) => ids.add(id));
    }
    if (currentMatch?.page === page) {
      currentMatch.wordIds.forEach((id) => ids.add(id));
    }
    if (cursorWordId !== undefined) {
      ids.add(cursorWordId);
    }
    return words.filter((word) => ids.has(word.id));
  }, [replace, currentMatch, page, words, cursorWordId]);

  // --- Save (spec § 4) ---
  async function save(): Promise<void> {
    if (doc === undefined || saving) {
      return;
    }
    const sent = history.present;
    setSaving(true);
    setError('');
    tell(t.saving);
    try {
      const saved = await gateway.save(sent);
      const name = `${fileName.trim() === '' ? doc.name : fileName.trim()}.pdf`;
      saveFile(saved.bytes, name, 'application/pdf');
      shell.fileOpened(name);
      keepNotice.current = true;
      setHistory((current) => markSaved(current, sent));
      const remnants = remnantsMessage(t, saved.remnants);
      tell(remnants ?? t.saved, { warning: remnants !== undefined });
    } catch (caught) {
      setNotice(undefined);
      setError(saveFailureMessage(t, failureOf(caught)));
    } finally {
      setSaving(false);
    }
  }

  /**
   * "Redact" (D-059): the document with its edits goes to "Redact a PDF" in memory only, not
   * in the address nor in the browser's storage; the edits are carried, so none is lost.
   */
  async function redactNext(): Promise<void> {
    if (doc === undefined || saving) {
      return;
    }
    const sent = history.present;
    setSaving(true);
    setError('');
    try {
      const saved = await gateway.save(sent);
      const name = `${fileName.trim() === '' ? doc.name : fileName.trim()}.pdf`;
      fileHandoff.offer([
        new File([new Uint8Array(saved.bytes)], name, { type: 'application/pdf' }),
      ]);
      setHistory((current) => markSaved(current, sent));
      // After the state is taken in: the guard must not ask about changes that travel along.
      window.setTimeout(() => {
        navigate('/pdf/redact');
      }, 0);
    } catch (caught) {
      setError(saveFailureMessage(t, failureOf(caught)));
    } finally {
      setSaving(false);
    }
  }

  // --- Shortcuts (spec § 6) ---
  useEditorKeyboard(doc !== undefined, {
    find: openSearch,
    save: () => void save(),
    undo: () => {
      setHistory(undo);
    },
    redo: () => {
      setHistory(redo);
    },
    tool: setTool,
    selectedId,
    duplicate,
    remove,
    move: moved,
    escape: () => {
      if (textDraft !== undefined) {
        setTextDraft(undefined);
      } else if (replace !== undefined) {
        setReplace(undefined);
      } else if (pending !== undefined) {
        setPending(undefined);
      } else if (selectedId !== undefined) {
        setSelectedId(undefined);
      } else if (cursorWordId !== undefined || replaceBlocked) {
        setCursorWordId(undefined);
        setReplaceBlocked(false);
      } else if (search !== undefined) {
        closeSearch();
      } else if (tool !== 'select') {
        setTool('select');
      }
    },
    zoom: changeZoom,
    page: (by) => {
      goToPage(page + by);
    },
  });

  // A PDF pasted with Ctrl V, anywhere but in a field; an image pasted goes on the page (A6).
  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length === 0 || isTyping(event.target)) {
        return;
      }
      event.preventDefault();
      const [file] = files;
      if (doc !== undefined && files.length === 1 && file?.type.startsWith('image/') === true) {
        setToolState('image');
        setPanelOpen(true);
        chooseImage(file);
      } else {
        takeFiles(files);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  });

  const fileDrop = useFileDrop((files) => {
    const [file] = files;
    if (
      file !== undefined &&
      files.length === 1 &&
      file.type.startsWith('image/') &&
      doc !== undefined
    ) {
      setToolState('image');
      setPanelOpen(true);
      chooseImage(file);
    } else {
      takeFiles(files);
    }
  }, busy);

  const confirmDialog = useModalDialog({
    open: confirmFile !== undefined,
    onClose: () => {
      setConfirmFile(undefined);
    },
  });
  const toolsDialog = useModalDialog({
    open: toolsOpen,
    onClose: () => {
      setToolsOpen(false);
    },
  });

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
      toolId={PDF_EDITOR_ID}
      toolName={t.toolName}
      description={alias.description[locale]}
      icon="pen"
      tint="coral"
    />
  );

  if (doc === undefined || frame === undefined) {
    return (
      <div className="ed ed-is-empty">
        {band}
        {error !== '' && (
          <div role="alert" className="org-errors">
            <ul>
              <li>{error}</li>
            </ul>
          </div>
        )}
        <EmptyScreen
          busy={busy}
          status={busy ? t.opening : ''}
          onFiles={takeFiles}
          onExample={loadTheExample}
        />
        {help}
      </div>
    );
  }

  const summary = doc.summary;
  const filled = summary.fields.filter((field) =>
    isFilled(plan.fields[field.name] ?? field.value),
  ).length;
  const placing = pending !== undefined;
  const hint = toolHint(t, tool, annotate, placing);
  const keysHint = walksWords
    ? t.pageKeysWords
    : tool === 'select' || tool === 'fill'
      ? hint
      : t.pageKeysPlace;
  const ghost =
    pending === undefined
      ? undefined
      : (() => {
          const rect = imageAt(pending, frame, page, { x: 0, y: 0 }).rect;
          return {
            width: rect.x1 - rect.x0,
            height: rect.y1 - rect.y0,
            bytes: pending.bytes,
            format: pending.format,
          };
        })();
  const editedPages = new Set(plan.edits.map((edit) => edit.page));

  return (
    <div className="ed">
      {/* The editor fills the window under the top bar; the help comes after it. */}
      <div className="ed-frame">
        {band}
        <DocBar
          t={t}
          busy={busy}
          saving={saving}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          zoom={zoom}
          pageText={t.statusPage(page + 1, summary.pageCount)}
          pageShort={`${String(page + 1)}/${String(summary.pageCount)}`}
          pagesOpen={pagesOpen}
          searchOpen={search !== undefined}
          searchButton={searchButton}
          fileName={fileName}
          onFiles={takeFiles}
          onUndo={() => {
            setHistory(undo);
          }}
          onRedo={() => {
            setHistory(redo);
          }}
          onZoom={changeZoom}
          onFit={() => {
            setZoomMode('fit');
            setZoom(fitScale(frame.width));
          }}
          onPages={() => {
            setPagesOpen((open) => !open);
          }}
          onSearch={() => {
            if (search === undefined) {
              openSearch();
            } else {
              closeSearch();
            }
          }}
          onFileName={setFileName}
          onSave={() => void save()}
          onRedact={() => void redactNext()}
        />

        {search !== undefined && (
          <SearchBar
            t={t}
            search={search}
            input={searchInput}
            canReplace={currentMatch !== undefined && currentMatch.page === page}
            onQuery={runSearch}
            onStep={stepSearch}
            onReplace={() => {
              if (currentMatch !== undefined) {
                const chosen = words.filter((word) => currentMatch.wordIds.includes(word.id));
                setToolState('replace');
                startReplace(chosen[0], chosen);
              }
            }}
            onClose={closeSearch}
          />
        )}

        <ToolBar t={t} tool={tool} hint={hint} onChoose={chooseTool} />

        {error !== '' && (
          <div role="alert" className="org-errors ed-errors">
            <ul>
              <li>{error}</li>
            </ul>
            <button
              type="button"
              className="icon-button"
              aria-label={t.close}
              onClick={() => {
                setError('');
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        <div className={`ed-work${fileDrop.dragging ? ' is-dragging' : ''}`} {...fileDrop.handlers}>
          <PageList
            t={t}
            view={view}
            frames={doc.frames}
            page={page}
            open={pagesOpen}
            edited={editedPages}
            onPage={goToPage}
          />

          <div className="ed-canvas" ref={canvasArea}>
            <PageStage
              key={page}
              view={view}
              page={page}
              scale={zoom}
              frame={frame}
              label={t.pageNumber(page + 1)}
              keysHint={keysHint}
              edits={pageEdits}
              words={words}
              fonts={summary.fonts}
              fields={tool === 'fill' ? summary.fields : []}
              gesture={gestureOf(tool, annotate)}
              selectedId={selectedId}
              marked={marked}
              hoverable={walksWords && replace === undefined}
              strokeColour={annotate.colour}
              ghost={ghost}
              onKeyDown={pageKey}
              onPress={press}
              onDoublePress={doublePress}
              onZoom={(next) => {
                setZoomMode('manual');
                setZoom(next);
              }}
              onMove={(id, dx, dy) => {
                moved(id, dx, dy);
              }}
              onRect={dragged}
              onInk={inked}
              onFieldClick={(name) => {
                const index = summary.fields.findIndex((field) => field.name === name);
                setPanelOpen(true);
                focusSoon(() => document.getElementById(`ed-field-${String(index)}`));
              }}
              onCanvas={(canvas, transform) => {
                drawn.current = { canvas, transform };
              }}
            >
              {(transform) => (
                <>
                  <ObjectLayer
                    t={t}
                    transform={transform}
                    edits={pageEdits}
                    words={words}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    onMove={moved}
                    onChange={(edit, merge) => {
                      change((current) => updateEdit(current, edit, merge));
                    }}
                    onRemove={remove}
                    onDuplicate={duplicate}
                    onOpen={(id) => {
                      const edit = pageEdits.find((candidate) => candidate.id === id);
                      if (edit?.kind === 'replace') {
                        // Enter on a replaced text opens it again (D-062 § 2).
                        setToolState('replace');
                        reopenReplace(edit);
                        return;
                      }
                      setSelectedId(id);
                      setPanelOpen(true);
                      focusSoon(() =>
                        document.querySelector<HTMLElement>(
                          '.ed-panel .ed-sec input, .ed-panel .ed-sec textarea, .ed-panel .ed-sec select, .ed-panel .ed-sec button',
                        ),
                      );
                    }}
                  />
                  {replace?.page === page && (
                    <ReplaceInline
                      key={`${replace.editId ?? 'new'}|${replace.wordIds.join(',')}`}
                      t={t}
                      transform={transform}
                      zoom={zoom}
                      replace={replace}
                      chosen={replaceWords(replace)}
                      fonts={summary.fonts}
                      missing={missing}
                      onText={(text) => {
                        editReplace({ text });
                      }}
                      onConfirm={confirmReplace}
                      onCancel={() => {
                        setReplace(undefined);
                        focusSoon(() => document.getElementById(PAGE_ID));
                      }}
                    />
                  )}
                  {textDraft?.page === page && (
                    <TextDraftInline
                      t={t}
                      transform={transform}
                      zoom={zoom}
                      draft={textDraft}
                      style={textStyle}
                      fonts={summary.fonts}
                      onText={(text) => {
                        setTextDraft({ ...textDraft, text });
                      }}
                      onCommit={commitTextDraft}
                      onCancel={() => {
                        setTextDraft(undefined);
                      }}
                    />
                  )}
                  {tool === 'fill' && (
                    <FieldValues
                      transform={transform}
                      zoom={zoom}
                      page={page}
                      fields={summary.fields}
                      values={plan.fields}
                    />
                  )}
                </>
              )}
            </PageStage>
          </div>

          <aside
            className={`ed-panel${panelOpen ? ' is-open' : ''}${replace !== undefined ? ' is-compact' : ''}`}
            aria-labelledby={PANEL_TITLE_ID}
          >
            <EditorPanel
              t={t}
              summary={summary}
              page={page}
              frame={frame}
              tool={tool}
              selected={selected}
              pageEdits={pageEdits}
              words={words}
              scanned={pageText?.scanned === true}
              replace={replace}
              replaceBlocked={replaceBlocked}
              overflow={overflow}
              textStyle={textStyle}
              annotate={annotate}
              fieldValues={plan.fields}
              flatten={plan.flatten}
              imageError={imageError}
              imageInfo={(bytes) => imageInfos.current.get(bytes)}
              onUpdate={(edit, merge) => {
                change((current) => updateEdit(current, edit, merge));
              }}
              onRemove={remove}
              onDuplicate={duplicate}
              onReplaceText={(text) => {
                editReplace({ text });
              }}
              onReplaceFont={(font) => {
                editReplace({ font });
              }}
              onReplaceConfirm={confirmReplace}
              onReplaceCancel={() => {
                setReplace(undefined);
              }}
              onUseWhiteout={() => {
                chooseTool('whiteout');
              }}
              onAddText={() => {
                chooseTool('addText');
              }}
              onTextStyle={setTextStyle}
              onChooseImage={chooseImage}
              onSignature={openSignature}
              onAnnotate={setAnnotate}
              onField={(name, value) => {
                change((current) => setField(current, name, value));
              }}
              onFlatten={(flatten) => {
                change((current) => setFlatten(current, flatten));
              }}
              onClearFields={() => {
                change((current) => clearFields(current, summary.fields));
              }}
              onPageBackground={pageBackground}
              onClose={() => {
                setPanelOpen(false);
              }}
            />
          </aside>
        </div>

        <StatusLine
          t={t}
          page={page}
          pageCount={summary.pageCount}
          zoom={zoom}
          toolLabel={toolLabel(t, tool, annotate)}
          filled={summary.fields.length > 0 ? filled : undefined}
          changes={changeCount(history)}
          notice={notice}
          announcement={announcement}
        />

        <div className="m-bottom ed-phone-bar">
          <button
            type="button"
            className="btn btn-ghost btn-icon-on-phone"
            onClick={() => {
              setToolsOpen(true);
            }}
          >
            <Icon name="sliders" size={18} />
            <span className="btn-label">{t.tools}</span>
          </button>
          <button
            type="button"
            className="btn btn-accent"
            disabled={saving}
            onClick={() => void save()}
          >
            <Icon name="download" size={18} />
            {saving ? t.saving : t.save}
          </button>
        </div>
      </div>

      {toolsOpen && (
        <dialog ref={toolsDialog} className="m-sheet" aria-labelledby="ed-tools-title">
          <div className="m-sheet-inner">
            <span className="m-handle" aria-hidden="true" />
            <div className="m-sheet-head">
              <h2 id="ed-tools-title">{t.tools}</h2>
              <button
                type="button"
                className="icon-button"
                aria-label={t.close}
                onClick={() => {
                  setToolsOpen(false);
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="m-toolgrid">
              <ToolButtons t={t} tool={tool} inSheet onChoose={chooseTool} />
              <button
                type="button"
                className="ed-tool"
                disabled={saving}
                onClick={() => {
                  setToolsOpen(false);
                  void redactNext();
                }}
              >
                <Icon name="redact" size={20} />
                <span>{t.redact}</span>
              </button>
            </div>
          </div>
        </dialog>
      )}

      {confirmFile !== undefined && (
        <dialog ref={confirmDialog} className="ed-modal" aria-labelledby="ed-confirm-title">
          <h2 id="ed-confirm-title">{t.replaceDocument}</h2>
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

      <SignatureDialog
        open={signOpen}
        saved={savedSignature}
        returnFocusTo={signOrigin}
        onClose={() => {
          setSignOpen(false);
        }}
        onPlace={placeSignature}
        onForget={() => {
          signatures.forget();
          setSavedSignature(undefined);
        }}
      />
      {help}
    </div>
  );
}
