import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Point } from '../../engines/pdf/content/Geometry';
import { union } from '../../engines/pdf/content/Geometry';
import type {
  AnnotationEdit,
  Edit,
  FieldValue,
  FontSelection,
  ImageEdit,
  TextStyle,
} from '../../engines/pdf/edit/EditPlan';
import {
  EDITOR_LIMITS,
  type DocumentSummary,
  type EditorWord,
  type PageText,
  type SearchMatch,
} from '../../engines/pdf/edit/PdfEditorDocument';
import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { useToolShell } from '../../app/shell/ToolShellContext';
import { Icon, type IconName } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import { PDF_EDITOR_ID, presetOf, type EditorToolName } from './aliases';
import { EditorPanel, type AnnotateSettings, type ReplaceDraft } from './EditorPanel';
import { failureOf, type EditorGateway } from './EditorGateway';
import {
  addEdit,
  changeCount,
  clearFields,
  emptyHistory,
  isDirty,
  planOf,
  redo,
  removeEdit,
  setField,
  setFlatten,
  undo,
  updateEdit,
  type EditorHistory,
} from './editorState';
import {
  DEFAULT_TEXT_STYLE,
  defaultFont,
  dragRect,
  isFilled,
  editAt,
  lineOf,
  moveEdit,
  newEditId,
  quadsUnder,
  screenFont,
  wordAt,
} from './editTools';
import { EmptyScreen, PdfInput } from './EmptyScreen';
import { colourOfHex, screenBox, toScreen, type ViewTransform } from './geometry';
import { ImageFileError, readImageFile, type PlacedImageFile, type PngEncoder } from './imageFiles';
import { messages, type EditorMessages } from './messages';
import { PageStage, type Gesture } from './PageStage';
import type { PageFrame, PdfView } from './pdfView';
import { SignatureDialog } from './SignatureDialog';
import type { SignatureStore } from './SignatureStore';

interface OpenDocument {
  /** File name without `.pdf`. */
  readonly name: string;
  readonly summary: DocumentSummary;
  readonly frames: readonly PageFrame[];
}

interface TextDraft {
  readonly page: number;
  readonly origin: Point;
  readonly text: string;
}

interface SearchState {
  readonly query: string;
  readonly matches: readonly SearchMatch[];
  readonly index: number;
}

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const TOOL_KEYS: Readonly<Record<string, EditorToolName>> = {
  v: 'select',
  e: 'replace',
  t: 'addText',
  i: 'image',
  s: 'signature',
  w: 'whiteout',
  f: 'fill',
  a: 'annotate',
};
const TOOLS: readonly (readonly [EditorToolName, IconName])[] = [
  ['select', 'cursor'],
  ['replace', 'replaceText'],
  ['addText', 'addText'],
  ['image', 'image'],
  ['signature', 'sign'],
  ['whiteout', 'whiteout'],
  ['fill', 'form'],
  ['annotate', 'marker'],
];
/** Width of a signature when placed, in points (about 5 cm). */
const SIGNATURE_WIDTH = 140;

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

function baseName(name: string): string {
  return name.replace(/\.pdf$/i, '') || 'document';
}

function toolLabel(t: EditorMessages, tool: EditorToolName): string {
  return t[tool];
}

function toolHint(
  t: EditorMessages,
  tool: EditorToolName,
  annotate: AnnotateSettings,
  placing: boolean,
): string {
  if (placing) {
    return t.hintPlace;
  }
  switch (tool) {
    case 'select':
      return t.hintSelect;
    case 'replace':
      return t.hintReplace;
    case 'addText':
      return t.hintAddText;
    case 'image':
      return t.hintImage;
    case 'signature':
      return t.hintSignature;
    case 'whiteout':
      return t.hintWhiteout;
    case 'fill':
      return t.hintFill;
    case 'annotate':
      return annotate.tool === 'ink'
        ? t.hintAnnotateDraw
        : annotate.tool === 'shape'
          ? t.hintAnnotateShape
          : annotate.tool === 'note'
            ? t.hintAnnotateNote
            : t.hintAnnotateText;
  }
}

function gestureOf(tool: EditorToolName, annotate: AnnotateSettings): Gesture {
  switch (tool) {
    case 'select':
      return 'select';
    case 'whiteout':
      return 'rect';
    case 'annotate':
      if (annotate.tool === 'ink') {
        return 'ink';
      }
      if (annotate.tool === 'note') {
        return 'click';
      }
      if (annotate.tool === 'shape') {
        return annotate.shape === 'line' || annotate.shape === 'arrow' ? 'line' : 'rect';
      }
      return 'rect';
    default:
      return 'click';
  }
}

/** Bytes of a PNG data URL (a signature drawn in the dialog). */
function bytesOfDataUrl(url: string): Uint8Array {
  const binary = atob(url.slice(url.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** Size of a PNG from its header. */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return bytes.length >= 24
    ? { width: view.getUint32(16), height: view.getUint32(20) }
    : { width: 1, height: 1 };
}

/** The colour of the page under a rectangle, read on the drawn canvas (the page background). */
function sampleColour(
  canvas: HTMLCanvasElement | null,
  transform: ViewTransform | undefined,
  rect: { x0: number; y0: number; x1: number; y1: number },
): readonly [number, number, number] {
  const context = canvas?.getContext('2d', { willReadFrequently: true });
  if (canvas === null || context === null || context === undefined || transform === undefined) {
    return [1, 1, 1];
  }
  const ratio = canvas.width / Math.max(1, canvas.clientWidth || canvas.width);
  const corners = [
    { x: rect.x0, y: rect.y0 },
    { x: rect.x1, y: rect.y0 },
    { x: rect.x0, y: rect.y1 },
    { x: rect.x1, y: rect.y1 },
  ].map((corner) => toScreen(transform, corner));
  const samples = corners.map((corner) => {
    const x = Math.min(canvas.width - 1, Math.max(0, Math.round(corner.x * ratio)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.round(corner.y * ratio)));
    const [r = 255, g = 255, b = 255] = context.getImageData(x, y, 1, 1).data;
    return [r, g, b] as const;
  });
  // The lightest corner: a corner on a line or a letter would darken the zone.
  const lightest = samples.reduce((best, sample) =>
    sample[0] + sample[1] + sample[2] > best[0] + best[1] + best[2] ? sample : best,
  );
  return [lightest[0] / 255, lightest[1] / 255, lightest[2] / 255];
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
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [tool, setToolState] = useState<EditorToolName>(startTool);
  const [history, setHistory] = useState<EditorHistory>(() => emptyHistory(initialFlatten));
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [texts, setTexts] = useState<Readonly<Record<number, PageText>>>({});
  const [replace, setReplace] = useState<ReplaceDraft | undefined>(undefined);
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
  const [pending, setPending] = useState<
    (PlacedImageFile & { readonly signature: boolean }) | undefined
  >(undefined);
  const [imageError, setImageError] = useState('');
  const [signOpen, setSignOpen] = useState(false);
  const [savedSignature, setSavedSignature] = useState<string | undefined>(() => signatures.get());
  const [search, setSearch] = useState<SearchState | undefined>(undefined);
  const [confirmFile, setConfirmFile] = useState<File | undefined>(undefined);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  const canvasArea = useRef<HTMLDivElement>(null);
  const drawn = useRef<{ canvas: HTMLCanvasElement | null; transform: ViewTransform | undefined }>({
    canvas: null,
    transform: undefined,
  });
  const searchInput = useRef<HTMLInputElement>(null);

  const plan = planOf(history);
  const frame = doc?.frames[page];
  const pageText = texts[page];
  const words = useMemo(() => pageText?.words ?? [], [pageText]);
  const pageEdits = useMemo(
    () => plan.edits.filter((edit) => edit.page === page),
    [plan.edits, page],
  );
  const selected = plan.edits.find((edit) => edit.id === selectedId);
  const dirty = isDirty(history, initialFlatten);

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

  // A18: leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }
    function warn(event: BeforeUnloadEvent): void {
      event.preventDefault();
    }
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);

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
          setTexts((known) => ({ ...known, [page]: { words: [], lines: [], scanned: false } }));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [doc, page, texts, gateway]);

  /** The zoom that shows the whole width of a page in the work area. */
  function fitScale(pageWidth: number | undefined): number {
    const width = canvasArea.current?.clientWidth ?? 0;
    return width > 0 && pageWidth !== undefined && pageWidth > 0
      ? Math.max(0.25, (width - 48) / pageWidth)
      : 1;
  }

  function setTool(next: EditorToolName): void {
    setToolState(next);
    setReplace(undefined);
    setTextDraft(undefined);
    setSelectedId(undefined);
    setImageError('');
    if (next !== 'image' && next !== 'signature') {
      setPending(undefined);
    }
    if (next === 'signature') {
      setSignOpen(true);
    }
  }

  function chooseTool(next: EditorToolName): void {
    setTool(next);
    setToolsOpen(false);
    setPanelOpen(next !== 'select');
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
      setStatus(t.opening);
      try {
        const bytes = await file.arrayBuffer();
        const summary = await gateway.open(file.name, bytes.slice(0));
        const frames = await view.load(new Uint8Array(bytes));
        setDoc({ name: baseName(file.name), summary, frames });
        // At opening: 100 %, or less when the page is wider than the work area.
        window.requestAnimationFrame(() => {
          setZoom(Math.min(1, fitScale(frames[0]?.width)));
        });
        setFileName(baseName(file.name));
        setTextStyle((style) => ({ ...style, font: defaultFont(summary.fonts) }));
        setTexts({});
        setPage(0);
        setHistory(emptyHistory(initialFlatten));
        setSelectedId(undefined);
        setReplace(undefined);
        setTextDraft(undefined);
        setSearch(undefined);
        setToolState(startTool);
        setStatus('');
        if (startTool === 'signature') {
          setSignOpen(true);
        }
      } catch (caught) {
        const failure = failureOf(caught);
        setStatus('');
        switch (failure?.code) {
          case 'encrypted':
            setError(t.encrypted(file.name));
            break;
          case 'file-too-large':
          case 'total-too-large':
            setError(t.tooLarge);
            break;
          case 'too-many-pages':
            setError(t.tooManyPages);
            break;
          case 'timeout':
            setError(t.tooHeavy);
            break;
          case 'worker-failed':
            setError(t.workerFailed);
            break;
          default:
            setError(t.notAPdf);
        }
      } finally {
        setBusy(false);
      }
    },
    [gateway, view, t, initialFlatten, startTool],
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

  // A PDF pasted with Ctrl V, anywhere but in a field.
  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length > 0 && !isTyping(event.target)) {
        event.preventDefault();
        takeFiles(files);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [takeFiles]);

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
      () => {
        setReplace((current) =>
          current === undefined
            ? current
            : { ...current, check: { kind: 'impossible', missing: [] } },
        );
        setError(t.fontNotLoaded);
      },
    );
  }

  function startReplace(
    word: EditorWord | undefined,
    scope: 'word' | 'line' = 'word',
    chosen?: readonly EditorWord[],
  ): void {
    if (pageText?.scanned === true && word === undefined) {
      setPanelOpen(true);
      return;
    }
    if (word === undefined) {
      return;
    }
    if (!word.replaceable) {
      setStatus(t.notReplaceable);
      return;
    }
    const picked = chosen ?? (scope === 'line' ? lineOf(words, word) : [word]);
    const original = picked.map((candidate) => candidate.text).join(' ');
    const draft: ReplaceDraft = {
      page,
      wordIds: picked.map((candidate) => candidate.id),
      scope,
      original,
      text: original,
      style: {
        font: { kind: 'document', fontKey: word.fontKey },
        size: word.size,
        colour: word.fill,
      },
      check: undefined,
    };
    setReplace(draft);
    setSelectedId(undefined);
    setPanelOpen(true);
    checkReplace(draft);
  }

  function replaceWords(draft: ReplaceDraft): EditorWord[] {
    return words.filter((word) => draft.wordIds.includes(word.id));
  }

  function confirmReplace(): void {
    const draft = replace;
    if (draft?.check === undefined || draft.check.kind === 'impossible') {
      return;
    }
    const chosen = replaceWords(draft);
    const first = chosen[0];
    if (first === undefined) {
      return;
    }
    const check = draft.check;
    const font: FontSelection =
      check.kind === 'zap'
        ? { kind: 'zap', family: check.family, bold: check.bold, italic: check.italic }
        : draft.style.font;
    add(
      {
        kind: 'replace',
        id: newEditId('replace'),
        page: draft.page,
        glyphIds: chosen.flatMap((word) => word.glyphIds),
        text: draft.text,
        origin: first.origin,
        angle: first.angle,
        style: { ...draft.style, font },
      },
      false,
    );
    setReplace(undefined);
    setStatus(t.replaced);
  }

  // --- Images and signatures (A6, A7) ---
  function chooseImage(file: File): void {
    setImageError('');
    readImageFile(file, props.toPng).then(
      (image) => {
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
    const natural = pending.signature
      ? SIGNATURE_WIDTH
      : Math.min((pending.width * 72) / 96, frame.width * 0.4);
    const width = Math.max(8, natural);
    const height = (width * pending.height) / Math.max(1, pending.width);
    const edit: ImageEdit = {
      kind: 'image',
      id: newEditId('image'),
      page,
      rect: {
        x0: point.x - width / 2,
        y0: point.y - height / 2,
        x1: point.x + width / 2,
        y1: point.y + height / 2,
      },
      format: pending.format,
      bytes: pending.bytes,
      rotation: 0,
      opacity: 1,
      signature: pending.signature,
    };
    add(edit);
    setPending(undefined);
  }

  function placeSignature(png: string, keep: boolean): void {
    if (keep) {
      signatures.keep(png);
      setSavedSignature(signatures.get());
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
          startReplace(wordAt(words, point));
        }
        break;
      case 'addText':
        if (textDraft !== undefined) {
          // A click beside the text being typed ends it.
          commitTextDraft();
        } else {
          setTextDraft({
            page,
            origin: { x: point.x, y: point.y - textStyle.size * 0.8 },
            text: '',
          });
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
          const edit: AnnotationEdit = {
            kind: 'annotation',
            id: newEditId('note'),
            page,
            type: 'note',
            rect: { x0: point.x, y0: point.y - 20, x1: point.x + 20, y1: point.y },
            colour: colourOfHex(annotate.colour),
            opacity: 1,
            width: 1,
            contents: '',
          };
          add(edit);
          setPanelOpen(true);
        }
        break;
      case 'whiteout':
      case 'fill':
        break;
    }
  }

  function doublePress(point: Point): void {
    if (tool === 'select') {
      const word = wordAt(words, point);
      if (word !== undefined) {
        setToolState('replace');
        startReplace(word);
      }
    }
  }

  function dragged(from: Point, to: Point): void {
    const rect = dragRect(from, to, 0);
    if (tool === 'whiteout') {
      if (rect.x1 - rect.x0 < 3 || rect.y1 - rect.y0 < 3) {
        return;
      }
      add({
        kind: 'whiteout',
        id: newEditId('whiteout'),
        page,
        rect,
        colour: sampleColour(drawn.current.canvas, drawn.current.transform, rect),
      });
      setPanelOpen(true);
      return;
    }
    if (tool !== 'annotate') {
      return;
    }
    const common = {
      kind: 'annotation',
      page,
      colour: colourOfHex(annotate.colour),
      opacity: annotate.opacity,
    } as const;
    if (
      annotate.tool === 'highlight' ||
      annotate.tool === 'underline' ||
      annotate.tool === 'strike'
    ) {
      const quads = quadsUnder(words, rect);
      if (quads.length === 0) {
        return;
      }
      add(
        {
          ...common,
          id: newEditId(annotate.tool),
          type: annotate.tool,
          rect: quads.reduce(union),
          quads,
          width: 1,
        },
        false,
      );
      return;
    }
    if (annotate.tool === 'shape') {
      const pad = annotate.width;
      if (annotate.shape === 'line' || annotate.shape === 'arrow') {
        if (Math.hypot(to.x - from.x, to.y - from.y) < 3) {
          return;
        }
        const box = dragRect(from, to, 0);
        add(
          {
            ...common,
            id: newEditId(annotate.shape),
            type: annotate.shape,
            rect: {
              x0: box.x0 - pad * 3,
              y0: box.y0 - pad * 3,
              x1: box.x1 + pad * 3,
              y1: box.y1 + pad * 3,
            },
            paths: [[from, to]],
            width: annotate.width,
          },
          false,
        );
        return;
      }
      if (rect.x1 - rect.x0 < 3 || rect.y1 - rect.y0 < 3) {
        return;
      }
      add(
        {
          ...common,
          id: newEditId(annotate.shape),
          type: annotate.shape,
          rect,
          width: annotate.width,
        },
        false,
      );
    }
  }

  function inked(points: readonly Point[]): void {
    if (tool !== 'annotate' || annotate.tool !== 'ink' || points.length < 2) {
      return;
    }
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const pad = annotate.width;
    add(
      {
        kind: 'annotation',
        id: newEditId('ink'),
        page,
        type: 'ink',
        rect: {
          x0: Math.min(...xs) - pad,
          y0: Math.min(...ys) - pad,
          x1: Math.max(...xs) + pad,
          y1: Math.max(...ys) + pad,
        },
        paths: [points.slice()],
        colour: colourOfHex(annotate.colour),
        opacity: annotate.opacity,
        width: annotate.width,
      },
      false,
    );
  }

  function moved(id: string, dx: number, dy: number): void {
    const edit = plan.edits.find((candidate) => candidate.id === id);
    if (edit !== undefined) {
      change((current) => updateEdit(current, moveEdit(edit, dx, dy)));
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

  // --- Search (Ctrl F) ---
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
    return words.filter((word) => ids.has(word.id));
  }, [replace, currentMatch, page, words]);

  // --- Save (spec § 4) ---
  async function save(): Promise<void> {
    if (doc === undefined || saving) {
      return;
    }
    setSaving(true);
    setError('');
    setStatus(t.saving);
    try {
      const bytes = await gateway.save(planOf(history));
      const name = `${fileName.trim() === '' ? doc.name : fileName.trim()}.pdf`;
      saveFile(bytes, name, 'application/pdf');
      shell.fileOpened(name);
      setStatus(t.saved);
    } catch (caught) {
      const failure = failureOf(caught);
      setStatus('');
      if (failure?.code === 'image-not-erasable') {
        setError(t.imageNotErasable);
      } else if (
        failure?.code === 'unsupported-character' &&
        'character' in failure &&
        failure.character !== undefined
      ) {
        setError(t.noFontHas(`«\u00a0${failure.character}\u00a0»`));
      } else if (failure?.code === 'font-unavailable') {
        setError(t.fontNotLoaded);
      } else if (failure?.code === 'timeout') {
        setError(t.tooHeavy);
      } else {
        setError(t.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  }

  // --- Keyboard (spec § 6) ---
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      const state = { tool, selected, doc, history, search, replace };
      if (state.doc === undefined) {
        return;
      }
      const control = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (control && key === 'f') {
        event.preventDefault();
        setSearch((current) => current ?? { query: '', matches: [], index: 0 });
        window.setTimeout(() => searchInput.current?.focus(), 0);
        return;
      }
      if (control && key === 's') {
        event.preventDefault();
        void save();
        return;
      }
      if (isTyping(event.target)) {
        return;
      }
      if (control && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        setHistory((current) => undo(current));
      } else if (control && (key === 'y' || (key === 'z' && event.shiftKey))) {
        event.preventDefault();
        setHistory((current) => redo(current));
      } else if (control && key === 'd' && state.selected !== undefined) {
        event.preventDefault();
        duplicate(state.selected.id);
      } else if (!control && !event.altKey && TOOL_KEYS[key] !== undefined) {
        setTool(TOOL_KEYS[key]);
      } else if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        state.selected !== undefined
      ) {
        event.preventDefault();
        remove(state.selected.id);
      } else if (event.key.startsWith('Arrow') && state.selected !== undefined) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0;
        const edit = state.selected;
        setHistory((current) => updateEdit(current, moveEdit(edit, dx, dy), true));
      } else if (event.key === 'Escape') {
        setSelectedId(undefined);
        setReplace(undefined);
        setPending(undefined);
      } else if ((key === '+' || key === '=') && !control) {
        setZoom((current) => ZOOMS.find((value) => value > current + 0.001) ?? current);
      } else if (key === '-' && !control) {
        setZoom(
          (current) => [...ZOOMS].reverse().find((value) => value < current - 0.001) ?? current,
        );
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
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
        <EmptyScreen busy={busy} status={status} onFiles={takeFiles} onExample={loadTheExample} />
        {help}
      </div>
    );
  }

  const fieldValues: Readonly<Record<string, FieldValue>> = plan.fields;
  const filled = doc.summary.fields.filter((field) =>
    isFilled(fieldValues[field.name] ?? field.value),
  ).length;
  const placing = pending !== undefined;
  const hint = toolHint(t, tool, annotate, placing);
  const zoomText = `${String(Math.round(zoom * 100))}\u00a0%`;
  const fieldsShown = tool === 'fill' ? doc.summary.fields : [];

  const toolButtons = (inSheet: boolean): React.JSX.Element[] =>
    TOOLS.map(([name, icon]) => (
      <button
        key={name}
        type="button"
        className="ed-tool"
        aria-pressed={tool === name}
        tabIndex={inSheet || tool === name ? 0 : -1}
        onClick={() => {
          chooseTool(name);
        }}
      >
        <Icon name={icon} size={20} />
        <span>{toolLabel(t, name)}</span>
      </button>
    ));

  const redactButton = (
    <button type="button" className="ed-tool is-out" disabled title={t.redactSoon}>
      <Icon name="redact" size={20} />
      <span>{t.redact}</span>
    </button>
  );

  const panel = (
    <EditorPanel
      t={t}
      summary={doc.summary}
      page={page}
      frame={frame}
      tool={tool}
      selected={selected}
      pageEdits={pageEdits}
      scanned={pageText?.scanned === true}
      replace={replace}
      textStyle={textStyle}
      annotate={annotate}
      fieldValues={fieldValues}
      flatten={plan.flatten}
      imageError={imageError}
      hasPendingImage={placing}
      onUpdate={(edit, merge) => {
        change((current) => updateEdit(current, edit, merge));
      }}
      onRemove={remove}
      onDuplicate={duplicate}
      onReplaceText={(text) => {
        if (replace !== undefined) {
          const draft = { ...replace, text, check: undefined };
          setReplace(draft);
          checkReplace(draft);
        }
      }}
      onReplaceScope={(scope) => {
        const first =
          replace === undefined ? undefined : words.find((word) => word.id === replace.wordIds[0]);
        startReplace(first, scope);
      }}
      onReplaceFont={(font) => {
        if (replace !== undefined) {
          const draft = { ...replace, style: { ...replace.style, font }, check: undefined };
          setReplace(draft);
          checkReplace(draft);
        }
      }}
      onReplaceConfirm={confirmReplace}
      onReplaceCancel={() => {
        setReplace(undefined);
      }}
      onUseWhiteout={() => {
        chooseTool('whiteout');
      }}
      onTextStyle={setTextStyle}
      onChooseImage={chooseImage}
      onSignature={() => {
        setSignOpen(true);
      }}
      onAnnotate={setAnnotate}
      onField={(name, value) => {
        change((current) => setField(current, name, value));
      }}
      onFlatten={(flatten) => {
        change((current) => setFlatten(current, flatten));
      }}
      onClearFields={() => {
        change((current) => clearFields(current, doc.summary.fields));
      }}
      onClose={() => {
        setPanelOpen(false);
      }}
    />
  );

  return (
    <div className="ed">
      {band}
      <div className="ed-docbar">
        <PdfInput className="btn btn-ghost btn-small ed-desk" disabled={busy} onFiles={takeFiles}>
          <Icon name="folder" size={18} />
          {t.open}
        </PdfInput>
        <span className="org-sep ed-desk" aria-hidden="true" />
        <button
          type="button"
          className="icon-button"
          aria-label={t.undo}
          disabled={history.past.length === 0}
          onClick={() => {
            setHistory(undo);
          }}
        >
          <Icon name="undo" size={18} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t.redo}
          disabled={history.future.length === 0}
          onClick={() => {
            setHistory(redo);
          }}
        >
          <Icon name="redo" size={18} />
        </button>
        <span className="org-sep ed-desk" aria-hidden="true" />
        <button
          type="button"
          className="icon-button ed-desk"
          aria-label={t.zoomOut}
          disabled={zoom <= MIN_ZOOM}
          onClick={() => {
            setZoom(
              (current) => [...ZOOMS].reverse().find((value) => value < current - 0.001) ?? current,
            );
          }}
        >
          <Icon name="zoomOut" size={18} />
        </button>
        <span className="ed-zoom ed-desk">{zoomText}</span>
        <button
          type="button"
          className="icon-button ed-desk"
          aria-label={t.zoomIn}
          disabled={zoom >= MAX_ZOOM}
          onClick={() => {
            setZoom((current) => ZOOMS.find((value) => value > current + 0.001) ?? current);
          }}
        >
          <Icon name="zoomIn" size={18} />
        </button>
        <button
          type="button"
          className="icon-button ed-desk"
          aria-label={t.fitWidth}
          onClick={() => {
            setZoom(fitScale(frame.width));
          }}
        >
          <Icon name="fit" size={18} />
        </button>
        <span className="org-sep ed-desk" aria-hidden="true" />
        <span className="ed-phone ed-docbar-page">
          {t.statusPage(page + 1, doc.summary.pageCount)}
        </span>
        <button
          type="button"
          className="icon-button ed-phone"
          aria-label={t.pages}
          aria-expanded={pagesOpen}
          onClick={() => {
            setPagesOpen((open) => !open);
          }}
        >
          <Icon name="copy" size={18} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t.find}
          aria-expanded={search !== undefined}
          onClick={() => {
            setSearch((current) =>
              current === undefined ? { query: '', matches: [], index: 0 } : undefined,
            );
            window.setTimeout(() => searchInput.current?.focus(), 0);
          }}
        >
          <Icon name="search" size={18} />
        </button>
        <span className="org-spacer" />
        <label className="org-name ed-desk">
          <span className="visually-hidden">{t.fileName}</span>
          <input
            value={fileName}
            maxLength={120}
            onChange={(event) => {
              setFileName(event.target.value.replace(/[\\/:*?"<>|]/g, ''));
            }}
          />
          <span>.pdf</span>
        </label>
        <button
          type="button"
          className="btn btn-accent btn-small ed-desk"
          disabled={saving}
          onClick={() => void save()}
        >
          <Icon name="download" size={18} />
          {saving ? t.saving : t.save}
        </button>
      </div>

      {search !== undefined && (
        <div className="ed-search" role="search">
          <label className="visually-hidden" htmlFor="ed-search-input">
            {t.searchLabel}
          </label>
          <Icon name="search" size={18} />
          <input
            id="ed-search-input"
            ref={searchInput}
            className="inp"
            value={search.query}
            maxLength={200}
            onChange={(event) => {
              runSearch(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                stepSearch(event.shiftKey ? -1 : 1);
              } else if (event.key === 'Escape') {
                setSearch(undefined);
              }
            }}
          />
          <span className="ed-search-count" aria-live="polite">
            {search.query.trim() === ''
              ? ''
              : t.searchCount(
                  search.matches.length === 0 ? 0 : search.index + 1,
                  search.matches.length,
                )}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label={t.searchPrevious}
            disabled={search.matches.length === 0}
            onClick={() => {
              stepSearch(-1);
            }}
          >
            <span className="ed-flip-up">
              <Icon name="expand" size={18} />
            </span>
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t.searchNext}
            disabled={search.matches.length === 0}
            onClick={() => {
              stepSearch(1);
            }}
          >
            <Icon name="expand" size={18} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={currentMatch === undefined || currentMatch.page !== page}
            onClick={() => {
              if (currentMatch !== undefined) {
                const chosen = words.filter((word) => currentMatch.wordIds.includes(word.id));
                setToolState('replace');
                startReplace(chosen[0], 'word', chosen);
              }
            }}
          >
            {t.replaceThis}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t.searchClose}
            onClick={() => {
              setSearch(undefined);
            }}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      <div
        className="ed-tools"
        role="toolbar"
        aria-label={t.toolbar}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
            return;
          }
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>('.ed-tool:not(:disabled)'),
          );
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          const next =
            buttons[
              (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
            ];
          next?.focus();
          event.preventDefault();
        }}
      >
        {toolButtons(false)}
        <span className="org-sep" aria-hidden="true" />
        {redactButton}
        <p className="ed-hint">{hint}</p>
      </div>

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
        <nav className={`ed-thumbs${pagesOpen ? ' is-open' : ''}`} aria-label={t.pages}>
          <p className="ed-thumbs-head">{t.pagesCount(doc.summary.pageCount)}</p>
          <ol className="ed-thumb-list">
            {doc.frames.map((thumbFrame, index) => (
              <li key={index}>
                <Thumbnail
                  view={view}
                  page={index}
                  frame={thumbFrame}
                  current={index === page}
                  edits={plan.edits.some((edit) => edit.page === index)}
                  label={t.pageNumber(index + 1)}
                  onClick={() => {
                    setPage(index);
                    setSelectedId(undefined);
                    setReplace(undefined);
                    setTextDraft(undefined);
                    setPagesOpen(false);
                  }}
                />
              </li>
            ))}
          </ol>
          <a className="ed-thumbs-link" href="/pdf/organize">
            {t.reorder}
          </a>
        </nav>

        <div className="ed-canvas" ref={canvasArea}>
          <PageStage
            key={page}
            view={view}
            page={page}
            scale={zoom}
            frame={frame}
            label={t.pageNumber(page + 1)}
            edits={pageEdits}
            words={words}
            fonts={doc.summary.fonts}
            fields={fieldsShown}
            gesture={gestureOf(tool, annotate)}
            selectedId={selectedId}
            marked={marked}
            hoverable={tool === 'replace' && replace === undefined}
            strokeColour={annotate.colour}
            onPress={press}
            onDoublePress={doublePress}
            onMove={moved}
            onRect={dragged}
            onInk={inked}
            onFieldClick={(name) => {
              const index = doc.summary.fields.findIndex((field) => field.name === name);
              setPanelOpen(true);
              window.setTimeout(
                () => document.getElementById(`ed-field-${String(index)}`)?.focus(),
                0,
              );
            }}
            onCanvas={(canvas, transform) => {
              drawn.current = { canvas, transform };
            }}
          >
            {(transform) => (
              <>
                {replace?.page === page &&
                  (() => {
                    const chosen = replaceWords(replace);
                    if (chosen.length === 0) {
                      return null;
                    }
                    const box = screenBox(transform, chosen.map((word) => word.box).reduce(union));
                    const font = screenFont(replace.style.font, doc.summary.fonts);
                    return (
                      <input
                        className="ed-inline"
                        aria-label={t.newText}
                        // The field sits where the old text is, at its size.
                        style={{
                          left: box.left - 4,
                          top: box.top - 3,
                          minWidth: box.width + 8,
                          width: `${String(Math.max(replace.text.length, 4) * 0.62)}em`,
                          height: box.height + 6,
                          fontSize: replace.style.size * zoom,
                          fontFamily: font.family,
                          fontWeight: font.bold ? 700 : 400,
                          fontStyle: font.italic ? 'italic' : 'normal',
                        }}
                        value={replace.text}
                        // A click on a word opens this field to type at once (spec § 2).
                        // eslint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        onChange={(event) => {
                          const draft = { ...replace, text: event.target.value, check: undefined };
                          setReplace(draft);
                          checkReplace(draft);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            confirmReplace();
                          } else if (event.key === 'Escape') {
                            event.preventDefault();
                            setReplace(undefined);
                          }
                        }}
                      />
                    );
                  })()}
                {textDraft?.page === page &&
                  (() => {
                    const at = toScreen(transform, {
                      x: textDraft.origin.x,
                      y: textDraft.origin.y + textStyle.size * 0.8,
                    });
                    const font = screenFont(textStyle.font, doc.summary.fonts);
                    return (
                      <textarea
                        className="ed-inline ed-inline-text"
                        aria-label={t.text}
                        style={{
                          left: at.x - 3,
                          top: at.y - 2,
                          fontSize: textStyle.size * zoom,
                          fontFamily: font.family,
                          fontWeight: font.bold ? 700 : 400,
                          fontStyle: font.italic ? 'italic' : 'normal',
                        }}
                        value={textDraft.text}
                        maxLength={2000}
                        // The click on the page asks for a text right there (A5).
                        // eslint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        onChange={(event) => {
                          setTextDraft({ ...textDraft, text: event.target.value });
                        }}
                        onBlur={commitTextDraft}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            setTextDraft(undefined);
                          } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                            event.preventDefault();
                            commitTextDraft();
                          }
                        }}
                      />
                    );
                  })()}
                {fieldsShown.flatMap((field) => {
                  const value = fieldValues[field.name];
                  if (value === undefined) {
                    return [];
                  }
                  const shown =
                    typeof value === 'boolean'
                      ? value
                        ? '✓'
                        : ''
                      : Array.isArray(value)
                        ? value.join(', ')
                        : value;
                  return field.widgets
                    .filter((widget) => widget.page === page)
                    .map((widget) => {
                      const box = screenBox(transform, widget.rect);
                      return (
                        <span
                          key={`${field.name}-${String(widget.rect.x0)}-${String(widget.rect.y0)}`}
                          className="ed-field-value"
                          aria-hidden="true"
                          style={{
                            left: box.left,
                            top: box.top,
                            width: box.width,
                            height: box.height,
                            fontSize: Math.min(12 * zoom, box.height * 0.7),
                          }}
                        >
                          {shown}
                        </span>
                      );
                    });
                })}
              </>
            )}
          </PageStage>
        </div>

        <aside className={`ed-panel${panelOpen ? ' is-open' : ''}`} aria-label={t.settings}>
          {panel}
        </aside>
      </div>

      <div className="ed-status">
        <span className="ed-desk">{t.statusPage(page + 1, doc.summary.pageCount)}</span>
        <span className="ed-desk">{t.statusZoom(Math.round(zoom * 100))}</span>
        <span className="is-ink">{toolLabel(t, tool)}</span>
        {doc.summary.fields.length > 0 && <span className="ed-desk">{t.filledStatus(filled)}</span>}
        <span className="push" role="status">
          {status !== '' ? status : t.changes(changeCount(history))}
        </span>
      </div>

      <div className="m-bottom ed-phone-bar">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setToolsOpen(true);
          }}
        >
          <Icon name="sliders" size={18} />
          {t.tools}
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
              {toolButtons(true)}
              {redactButton}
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

interface ThumbnailProps {
  readonly view: PdfView;
  readonly page: number;
  readonly frame: PageFrame;
  readonly current: boolean;
  readonly edits: boolean;
  readonly label: string;
  readonly onClick: () => void;
}

const THUMB_WIDTH = 84;

/** A page in the list on the left, drawn when it comes into view. */
function Thumbnail({
  view,
  page,
  frame,
  current,
  edits,
  label,
  onClick,
}: ThumbnailProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const target = button.current;
    if (element === null || target === null) {
      return undefined;
    }
    let done = false;
    const draw = (): void => {
      if (!done) {
        done = true;
        view.render(page, element, THUMB_WIDTH / frame.width).catch(() => undefined);
      }
    };
    if (typeof IntersectionObserver !== 'function') {
      draw();
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        draw();
        observer.disconnect();
      }
    });
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [view, page, frame.width]);
  return (
    <button
      ref={button}
      type="button"
      className="ed-thumb"
      aria-current={current}
      aria-label={label}
      onClick={onClick}
    >
      <canvas
        ref={canvas}
        className="ed-thumb-canvas"
        style={{ width: THUMB_WIDTH, height: (THUMB_WIDTH * frame.height) / frame.width }}
        aria-hidden="true"
      />
      <span aria-hidden="true">{page + 1}</span>
      {edits && (
        <span className="ed-thumb-mark" aria-hidden="true">
          ●
        </span>
      )}
    </button>
  );
}
