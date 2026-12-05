import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { ImageError } from '../../engines/image/ImageError';
import { OutputFormats } from '../../engines/image/OutputFormats';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useNarrow } from '../../ui/useNarrow';
import { announcementOf, statusOf } from './announcement';
import { BatchList } from './BatchList';
import { CompareView } from './CompareView';
import { IMAGE_OPTIMIZER_ID } from './definition';
import { EmptyDrop } from './EmptyDrop';
import { numbersFor } from './format';
import { BatchToolbar, SingleToolbar } from './ImageToolbar';
import {
  isFresh,
  readyItems,
  shownItem,
  viewOf,
  type ImageItem,
  type ImageOptimizerSession,
} from './ImageOptimizerSession';
import { MainButton } from './MainButton';
import { mainButtonOf, type MainAction } from './mainAction';
import { errorMessage } from './messages';
import { MobileBar, MobileDrawer } from './MobileDrawer';
import { presetFor } from './presets';
import { NamesSection, SettingsPanel } from './SettingsPanel';
import { ALL_SOURCES, GUIDE, texts } from './texts';
import { useFocusRequest } from './useFocusRequest';

export interface ImageOptimizerProps {
  readonly alias: ToolAlias;
  readonly session: ImageOptimizerSession;
  /** The example photo, served by the site (spec A10). */
  readonly loadExample: () => Promise<File>;
  /** False when the browser lacks a worker, `createImageBitmap` or `OffscreenCanvas` (E10). */
  readonly supported: boolean;
}

/** Inputs where Ctrl V pastes text; a slider or a radio button does not take text. */
const TEXT_INPUTS = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number']);

/** Whether a text field has the focus: Ctrl V there pastes text, not images. */
function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target instanceof HTMLInputElement) {
    return TEXT_INPUTS.has(target.type);
  }
  return target.isContentEditable || target instanceof HTMLTextAreaElement;
}

/**
 * The image tool (mockup images-optimize.html, D-050): an empty drop zone, then one image
 * compared before / after, or a list for several, with the settings in a panel on the right
 * (a drawer on a phone). The address only chooses the settings at first (D-025).
 */
export function ImageOptimizer({
  alias,
  session,
  loadExample,
  supported,
}: ImageOptimizerProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const narrow = useNarrow();
  const state = useStore(session);
  const preset = presetFor(alias.preset);
  const view = viewOf(state);
  const shown = shownItem(state);
  const [otherSizeOpen, setOtherSizeOpen] = useState(preset.otherSizeOpen);
  const [exampleFailed, setExampleFailed] = useState(false);
  const [zipError, setZipError] = useState<string | undefined>();
  const [drawerOpen, setDrawerOpen] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const drawerTitle = useId();
  const focusAfter = useFocusRequest(root);
  const guide = GUIDE[locale];

  // Another address of the tool (search, link) keeps the page: take its settings (D-025).
  const [shownPreset, setShownPreset] = useState(alias.preset);
  if (shownPreset !== alias.preset) {
    setShownPreset(alias.preset);
    setOtherSizeOpen(preset.otherSizeOpen);
  }
  const firstPreset = useRef(alias.preset);
  useEffect(() => {
    if (firstPreset.current !== alias.preset) {
      firstPreset.current = alias.preset;
      session.update(presetFor(alias.preset).settings);
    }
  }, [alias.preset, session]);

  // On a phone, the drawer opens with one image (mockup) and stays closed on the list.
  const [drawerView, setDrawerView] = useState(view);
  if (drawerView !== view) {
    setDrawerView(view);
    setDrawerOpen(view === 'single');
  }

  function add(files: readonly File[]): void {
    setExampleFailed(false);
    setZipError(undefined);
    void session.add(files);
  }

  // Images pasted with Ctrl V anywhere on the page but in a text field (spec, point 1).
  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      if (isEditable(event.target)) {
        return;
      }
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length > 0) {
        event.preventDefault();
        setExampleFailed(false);
        void session.add(files);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [session]);

  const drop = useFileDrop(add, !supported);

  async function tryExample(): Promise<void> {
    setExampleFailed(false);
    try {
      add([await loadExample()]);
    } catch {
      setExampleFailed(true); // Offline, or the file is missing.
    }
  }

  function download(item: ImageItem): void {
    const { result } = item;
    if (result !== undefined) {
      saveFile(result.bytes, session.outputName(item), OutputFormats.mimeType(result.format));
    }
  }

  function downloadAll(): void {
    setZipError(undefined);
    const valid = state.items.filter((item) => item.image !== undefined);
    const ready = readyItems(state);
    if (valid.length === 1 && ready[0] !== undefined) {
      download(ready[0]); // One image: the file itself, not a ZIP of one file (A16).
      return;
    }
    try {
      saveFile(session.zip(), t.zipName, 'application/zip');
    } catch (error) {
      if (error instanceof ImageError) {
        setZipError(errorMessage(locale, error));
      }
    }
  }

  function runMain(action: MainAction): void {
    if (action === 'download') {
      if (shown !== undefined) {
        download(shown);
      }
    } else if (action === 'download-all') {
      downloadAll();
    } else {
      setZipError(undefined);
      void session.run();
    }
  }

  /** Opens one image of the list; the focus goes to its comparison (A12). */
  function open(id: number): void {
    focusAfter({ kind: 'compare' });
    session.focus(id);
  }

  /** Back to the list; the focus goes back to the line of the image. */
  function back(id: number): void {
    focusAfter({ kind: 'row', id });
    session.focus(undefined);
  }

  /** Removes a file; the focus goes to the next line, or to "Add" (A9, A15). */
  function remove(id: number): void {
    const index = state.items.findIndex((item) => item.id === id);
    const next = state.items[index + 1];
    focusAfter(next === undefined ? { kind: 'add' } : { kind: 'row', id: next.id });
    session.remove(id);
  }

  /** Stops the batch; the focus goes to the main button, enabled again (A14). */
  function cancel(): void {
    focusAfter({ kind: 'main' });
    session.cancel();
  }

  function closeDrawer(): void {
    setDrawerOpen(false);
    settingsButton.current?.focus();
  }

  const fileInput = (
    <input
      ref={picker}
      type="file"
      className="visually-hidden"
      tabIndex={-1}
      aria-hidden="true"
      accept="image/*,.avif,.svg,.heic,.heif"
      multiple
      onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = '';
        if (files.length > 0) {
          add(files);
        }
      }}
    />
  );
  const pick = (): void => {
    picker.current?.click();
  };

  let toolbar: React.ReactNode = null;
  let work: React.ReactNode;
  let panel: React.ReactNode = null;

  if (!supported) {
    work = (
      <div className="img-empty">
        <p className="img-note">{t.unsupported}</p>
      </div>
    );
  } else if (view === 'empty') {
    work = (
      <EmptyDrop
        formats={preset.expects ?? ALL_SOURCES}
        refusals={state.refusals}
        leftOut={state.leftOut}
        exampleFailed={exampleFailed}
        dragging={drop.dragging}
        dropHandlers={drop.handlers}
        onFiles={add}
        onExample={() => void tryExample()}
      />
    );
  } else if (view === 'single' && shown !== undefined) {
    const fresh = isFresh(state, shown);
    toolbar = (
      <SingleToolbar
        item={shown}
        canGoBack={state.items.length > 1}
        narrow={narrow}
        onBack={() => {
          back(shown.id);
        }}
        onRemove={() => {
          remove(shown.id);
        }}
        onAdd={pick}
      />
    );
    work = (
      <CompareView
        key={shown.id}
        item={shown}
        fresh={fresh}
        status={statusOf(state, shown, locale)}
        compact={narrow}
      />
    );
    panel = (
      <>
        <ResultFacts item={shown} fresh={fresh} />
        <div className="img-side-section">
          <p className="img-side-label">{t.panel.settings}</p>
          <SettingsPanel
            state={state}
            session={session}
            shown={shown}
            otherSizeOpen={otherSizeOpen}
            onOtherSize={setOtherSizeOpen}
          />
        </div>
      </>
    );
  } else {
    toolbar = <BatchToolbar running={state.batch === 'running'} onAdd={pick} />;
    work = (
      <div className="img-batch-stage">
        {zipError !== undefined && <p className="img-note">{zipError}</p>}
        <BatchList
          state={state}
          compact={narrow}
          onOpen={open}
          onRemove={remove}
          onCancel={cancel}
          onDownload={download}
        />
      </div>
    );
    panel = (
      <>
        <div className="img-side-section">
          <p className="img-side-label">{t.panel.settings}</p>
          <SettingsPanel
            state={state}
            session={session}
            shown={undefined}
            otherSizeOpen={otherSizeOpen}
            onOtherSize={setOtherSizeOpen}
          />
        </div>
        <div className="img-side-section">
          <p className="img-side-label">{t.settings.names}</p>
          <NamesSection state={state} session={session} />
        </div>
      </>
    );
  }

  const mainAction =
    panel === null ? null : (
      <MainButton button={mainButtonOf(state, locale, narrow)} narrow={narrow} onClick={runMain} />
    );
  const panelLabel = view === 'single' ? t.panel.single : t.panel.batch;

  return (
    <>
      <div className="img-tool" ref={root}>
        <ToolBand
          toolId={IMAGE_OPTIMIZER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="shrink"
          tint="blue"
        />
        {/* The one live region of the tool: its text changes when there is news (spec § 6). */}
        <p className="visually-hidden" role="status" aria-atomic="true">
          {supported ? announcementOf(state, locale, { exampleFailed, zipError }) : ''}
        </p>
        {fileInput}
        {panel === null ? (
          work
        ) : (
          <>
            <div className="img-toolbar">
              {toolbar}
              {!narrow && <div className="img-toolbar-actions">{mainAction}</div>}
            </div>
            <div className="img-work" {...drop.handlers}>
              {work}
              {narrow ? (
                <MobileDrawer
                  id={drawerId}
                  titleId={drawerTitle}
                  open={drawerOpen}
                  closeButton={closeButton}
                  onClose={closeDrawer}
                >
                  {panel}
                </MobileDrawer>
              ) : (
                <aside className="img-side" aria-label={panelLabel}>
                  {panel}
                </aside>
              )}
            </div>
            {narrow && (
              <MobileBar
                drawerId={drawerId}
                drawerOpen={drawerOpen}
                settingsButton={settingsButton}
                onOpen={() => {
                  setDrawerOpen(true);
                  requestAnimationFrame(() => closeButton.current?.focus());
                }}
              >
                {mainAction}
              </MobileBar>
            )}
          </>
        )}
      </div>
      <div className="img-help">
        <ToolHelp
          steps={guide.steps}
          tips={guide.tips}
          action={
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => void tryExample()}
            >
              {t.empty.example}
            </button>
          }
        />
      </div>
    </>
  );
}

/** Original, result and gain, then the dimensions before → after (mockup, "Result"). */
function ResultFacts({
  item,
  fresh,
}: {
  readonly item: ImageItem;
  readonly fresh: boolean;
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].panel;
  const numbers = numbersFor(locale);
  const result = fresh ? item.result : undefined;
  const size = item.image?.size;
  return (
    <div className="img-side-section">
      <p className="img-side-label">{t.result}</p>
      <dl className="img-facts">
        <div>
          <dt>{t.original}</dt>
          <dd>{numbers.bytes(item.file.size)}</dd>
        </div>
        <div>
          <dt>{t.output}</dt>
          <dd>{result === undefined ? '…' : numbers.bytes(result.bytes.length)}</dd>
        </div>
        <div>
          <dt>{t.gain}</dt>
          <dd className={result !== undefined && !result.heavier ? 'img-gain' : undefined}>
            {result === undefined ? '…' : numbers.gain(item.file.size, result.bytes.length)}
          </dd>
        </div>
      </dl>
      {size !== undefined && (
        <p className="img-hint">
          {numbers.size(size)}
          {result !== undefined && ` → ${numbers.size(result)}`}
          &nbsp;px
        </p>
      )}
    </div>
  );
}
