import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { ImageError } from '../../engines/image/ImageError';
import { OutputFormats } from '../../engines/image/OutputFormats';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useNarrow } from '../../ui/useNarrow';
import { BatchList } from './BatchList';
import { CompareView } from './CompareView';
import { IMAGE_OPTIMIZER_ID } from './definition';
import { EmptyDrop } from './EmptyDrop';
import { numbersFor } from './format';
import {
  isFresh,
  needsRun,
  readyItems,
  shownItem,
  viewOf,
  type ImageItem,
  type ImageOptimizerSession,
  type OptimizerState,
} from './ImageOptimizerSession';
import { errorMessage } from './messages';
import { presetFor } from './presets';
import { NamesSection, SettingsPanel } from './SettingsPanel';
import { ALL_SOURCES, FORMAT_NAMES, GUIDE, texts } from './texts';

export interface ImageOptimizerProps {
  readonly alias: ToolAlias;
  readonly session: ImageOptimizerSession;
  /** The example photo, served by the site (spec A10). */
  readonly loadExample: () => Promise<File>;
  /** False when the browser lacks a worker, `createImageBitmap` or `OffscreenCanvas` (E10). */
  readonly supported: boolean;
}

/** Whether a field has the focus: Ctrl V there pastes text, not images. */
function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
  );
}

/** The sentence under the comparison: the encoder loading, the work, a failure, a remark. */
function statusOf(state: OptimizerState, item: ImageItem, locale: 'en' | 'fr'): string {
  const t = texts[locale];
  if (state.preparing !== undefined) {
    return t.status.preparing(FORMAT_NAMES[state.preparing]);
  }
  if (item.status === 'running') {
    return t.status.working;
  }
  if (item.error !== undefined && item.status !== 'done') {
    return errorMessage(locale, item.error);
  }
  if (item.result?.kept === true) {
    return t.notes.kept;
  }
  if (item.result?.heavier === true) {
    return t.notes.heavier;
  }
  return '';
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
  const numbers = numbersFor(locale);
  const narrow = useNarrow();
  const state = useStore(session);
  const preset = presetFor(alias.preset);
  const view = viewOf(state);
  const shown = shownItem(state);
  const [otherSizeOpen, setOtherSizeOpen] = useState(preset.otherSizeOpen);
  const [exampleFailed, setExampleFailed] = useState(false);
  const [zipError, setZipError] = useState<string | undefined>();
  const [drawerOpen, setDrawerOpen] = useState(true);
  const picker = useRef<HTMLInputElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const drawerTitle = useId();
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

  // Images pasted with Ctrl V anywhere on the page but in a field (spec, point 1).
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

  const valid = state.items.filter((item) => item.image !== undefined);
  const ready = readyItems(state);
  const toRun = state.items.filter((item) => needsRun(state, item)).length;

  function downloadAll(): void {
    setZipError(undefined);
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

  let toolbar: React.ReactNode = null;
  let work: React.ReactNode;
  let mainAction: React.ReactNode = null;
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
    mainAction = (
      <button
        type="button"
        className={narrow ? 'btn btn-accent img-bottom-main' : 'btn btn-accent'}
        disabled={!fresh}
        onClick={() => {
          download(shown);
        }}
      >
        <Icon name="download" size={18} />
        {narrow ? t.mobile.download : t.toolbar.download}
      </button>
    );
    toolbar = (
      <>
        {state.items.length > 1 && (
          <button
            type="button"
            className="btn btn-ghost btn-small img-back"
            onClick={() => {
              session.focus(undefined);
            }}
          >
            <Icon name="arrow-right" size={18} />
            {t.toolbar.back}
          </button>
        )}
        <span className="img-file-chip">
          <Icon name="image" size={18} />
          <span className="img-file-name">{shown.file.name}</span>
          {shown.image !== undefined && (
            <span className="img-file-size">{numbers.size(shown.image.size)}</span>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label={t.toolbar.remove(shown.file.name)}
            onClick={() => {
              session.remove(shown.id);
            }}
          >
            <Icon name="close" size={18} />
          </button>
        </span>
        {!narrow && (
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => picker.current?.click()}
          >
            <Icon name="plus" size={18} />
            {t.toolbar.addImages}
          </button>
        )}
      </>
    );
    work = (
      <CompareView
        key={shown.id}
        item={shown}
        fresh={fresh}
        status={statusOf(state, shown, locale)}
        compact={narrow}
        quality={state.settings.quality}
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
    const running = state.batch === 'running';
    const finished = toRun === 0 && ready.length > 0;
    mainAction = (
      <button
        type="button"
        className={narrow ? 'btn btn-accent img-bottom-main' : 'btn btn-accent'}
        disabled={running || (!finished && toRun === 0)}
        onClick={() => {
          if (finished) {
            downloadAll();
          } else {
            setZipError(undefined);
            void session.run();
          }
        }}
      >
        <Icon name={finished || running ? 'download' : 'shrink'} size={18} />
        {finished || running
          ? valid.length === 1
            ? t.toolbar.download
            : t.toolbar.downloadZip
          : t.toolbar.optimize(toRun, numbers.number(toRun))}
      </button>
    );
    toolbar = (
      <button
        type="button"
        className="btn btn-ghost btn-small"
        disabled={running}
        onClick={() => picker.current?.click()}
      >
        <Icon name="plus" size={18} />
        {t.toolbar.add}
      </button>
    );
    work = (
      <div className="img-batch-stage">
        {zipError !== undefined && (
          <p className="img-note" role="alert">
            {zipError}
          </p>
        )}
        <BatchList state={state} session={session} compact={narrow} onDownload={download} />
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

  const panelLabel = view === 'single' ? t.panel.single : t.panel.batch;

  return (
    <>
      <div className="img-tool">
        <ToolBand
          toolId={IMAGE_OPTIMIZER_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="shrink"
          tint="blue"
        />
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
                <section
                  id={panelId}
                  className="img-drawer"
                  aria-labelledby={drawerTitle}
                  hidden={!drawerOpen}
                >
                  <span className="img-drawer-handle" aria-hidden="true" />
                  <div className="img-drawer-head">
                    <h2 id={drawerTitle}>{t.mobile.settings}</h2>
                    <button
                      ref={closeButton}
                      type="button"
                      className="icon-button"
                      aria-label={t.mobile.close}
                      onClick={() => {
                        setDrawerOpen(false);
                        settingsButton.current?.focus();
                      }}
                    >
                      <Icon name="close" size={18} />
                    </button>
                  </div>
                  <div className="img-drawer-body">{panel}</div>
                </section>
              ) : (
                <aside className="img-side" aria-label={panelLabel}>
                  {panel}
                </aside>
              )}
            </div>
            {narrow && (
              <div className="img-bottom">
                <button
                  ref={settingsButton}
                  type="button"
                  className="btn btn-ghost"
                  aria-expanded={drawerOpen}
                  aria-controls={panelId}
                  onClick={() => {
                    setDrawerOpen(true);
                    requestAnimationFrame(() => closeButton.current?.focus());
                  }}
                >
                  <Icon name="sliders" size={18} />
                  {t.mobile.settings}
                </button>
                {mainAction}
              </div>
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
