import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { QrDecoder } from '../../engines/qr/QrDecoder';
import type { QrLimits } from '../../engines/qr/QrLimits';
import { Icon } from '../../ui/icons';
import { frameGrabber } from './canvas';
import { FrameScanner, type CameraSession, type CameraState } from './CameraSession';
import { messageFor } from './messages';
import { useStore } from '../../ui/store';
import type { QrReaderSession, ReaderState } from './QrReaderSession';
import {
  CodeList,
  ReadPhoto,
  ReadThumb,
  ScanDetail,
  TypeBadge,
  type ResultActions,
} from './ScanResult';
import { useObjectUrl } from './readHelpers';
import { texts } from './texts';
import { useNarrow } from '../../ui/useNarrow';

/** Image types the picker offers; the content is checked anyway (spec § 5). */
const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';
/** "Reading…" shows only past this delay, so a quick read does not flicker (spec point 4). */
const READING_DELAY_MS = 300;

interface ReadViewProps {
  /** Create ⇄ Read, on the left of the tool bar. */
  readonly modeSwitch: ReactNode;
  readonly reader: QrReaderSession;
  readonly camera: CameraSession;
  readonly decoder: QrDecoder;
  readonly limits: QrLimits;
  readonly actions: ResultActions;
  /** Reads the example image served by the site. */
  readonly onExample: () => void;
  readonly exampleFailed: boolean;
}

/** "Read": an image dropped, picked, pasted, or the live camera, and what the codes hold. */
export function ReadView({
  modeSwitch,
  reader,
  camera,
  decoder,
  limits,
  actions,
  onExample,
  exampleFailed,
}: ReadViewProps): React.JSX.Element {
  const t = texts[useLocale()];
  const narrow = useNarrow();
  const state = useStore(reader);
  const cameraState = useStore(camera);
  const filePicker = useRef<HTMLInputElement>(null);
  const cameraButton = useRef<HTMLButtonElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const live = cameraState.status === 'starting' || cameraState.status === 'on';
  const unavailable = cameraState.status === 'blocked' && cameraState.reason === 'unavailable';
  const denied = cameraState.status === 'blocked' && cameraState.reason === 'denied';
  const hasResult =
    state.status === 'found' || state.status === 'none' || state.status === 'failed';
  const drop = useFileDrop(readFile);

  // A result takes the focus; a camera that stops gives it back to its button (spec § 7).
  const shown = useRef({ reader: state, camera: cameraState.status });
  useEffect(() => {
    const before = shown.current;
    shown.current = { reader: state, camera: cameraState.status };
    if (state !== before.reader && hasResult) {
      resultHeading.current?.focus();
    } else if (
      cameraState.status === 'off' &&
      (before.camera === 'on' || before.camera === 'starting')
    ) {
      cameraButton.current?.focus();
    }
  }, [state, cameraState.status, hasResult]);

  // The camera's start and stop are announced (spec § 7): the region stays in place.
  const [cameraNews, setCameraNews] = useState('');
  const [newsFor, setNewsFor] = useState(cameraState.status);
  if (newsFor !== cameraState.status) {
    setNewsFor(cameraState.status);
    setCameraNews(
      cameraState.status === 'starting'
        ? t.camera.starting
        : cameraState.status === 'on'
          ? t.camera.live
          : cameraState.status === 'off' && newsFor !== 'blocked'
            ? t.camera.stopped
            : '',
    );
  }

  function readFile(file: File | undefined): void {
    if (file !== undefined) {
      camera.stop();
      void reader.read(file);
    }
  }

  // An image pasted with Ctrl+V, anywhere on the page but in a field (A15).
  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      if (isEditable(event.target)) {
        return;
      }
      const file = event.clipboardData?.files[0];
      if (file !== undefined) {
        event.preventDefault();
        camera.stop();
        void reader.read(file);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [reader, camera]);

  const startCamera = (): void => {
    reader.clear();
    void camera.start();
  };
  const chooseImage = (): void => {
    filePicker.current?.click();
  };
  const cameraLabel = live ? t.camera.stop : t.read.camera;

  let source: ReactNode;
  if (live) {
    source = (
      <CameraView
        camera={camera}
        state={cameraState}
        decoder={decoder}
        onChoose={chooseImage}
        onFound={(texts) => {
          camera.stop();
          reader.showScanned(texts);
        }}
      />
    );
  } else if (denied) {
    source = (
      <>
        {/* The card still takes a dropped image: the camera is never the only way (E16). */}
        <div
          className={drop.dragging ? 'qr-drop-area is-dragging' : 'qr-drop-area'}
          {...drop.handlers}
        >
          <BlockedCamera onRetry={startCamera} />
        </div>
        <div className="qr-camera-below">
          <button type="button" className="btn btn-ghost" onClick={chooseImage}>
            <Icon name="upload" size={18} />
            {t.read.choose}
          </button>
        </div>
      </>
    );
  } else if (narrow && hasResult) {
    // On a phone, after a reading, the result comes first: the drop zone shrinks to a line.
    source = <DropLine onFile={readFile} />;
  } else {
    source = (
      <ImageDrop
        onFile={readFile}
        onExample={onExample}
        busy={state.status === 'reading'}
        showPaste={!narrow}
      />
    );
  }

  return (
    <>
      <div className="qr-toolbar">
        {modeSwitch}
        <div className="qr-toolbar-actions">
          {unavailable && (
            <span className="qr-no-camera" role="alert">
              {t.camera.unavailable}
            </span>
          )}
          <button
            ref={cameraButton}
            type="button"
            className={live ? 'btn btn-ink' : 'btn btn-ghost'}
            disabled={unavailable}
            aria-label={narrow ? cameraLabel : undefined}
            onClick={
              live
                ? () => {
                    camera.stop();
                  }
                : startCamera
            }
          >
            <Icon name={live ? 'stop' : 'camera'} size={18} />
            {!narrow && cameraLabel}
          </button>
        </div>
      </div>
      <div className="qr-read">
        <div className="qr-read-source-column">
          {source}
          {exampleFailed && (
            <p className="field-error" role="alert">
              {t.exampleFailed}
            </p>
          )}
          <input
            ref={filePicker}
            className="visually-hidden"
            type="file"
            accept={IMAGE_TYPES}
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              readFile(file);
            }}
          />
        </div>
        <ResultPanel
          state={state}
          limits={limits}
          actions={actions}
          live={live}
          onCamera={startCamera}
          headingRef={resultHeading}
        />
        <p className="visually-hidden" role="status">
          {cameraNews}
        </p>
      </div>
    </>
  );
}

/** A field where Ctrl+V pastes text: the page leaves its paste alone. */
function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select') !== null)
  );
}

/** Drag and drop of one file onto an element. */
function useFileDrop(onFile: (file: File | undefined) => void) {
  const [dragging, setDragging] = useState(false);
  return {
    dragging,
    handlers: {
      onDragOver(event: DragEvent<HTMLElement>): void {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          setDragging(true);
        }
      },
      onDragLeave(): void {
        setDragging(false);
      },
      onDrop(event: DragEvent<HTMLElement>): void {
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file !== undefined) {
          event.preventDefault();
          onFile(file);
        }
      },
    },
  };
}

interface ImageDropProps {
  readonly onFile: (file: File | undefined) => void;
  readonly onExample: () => void;
  readonly busy: boolean;
  /** "or paste it with Ctrl V": not on a phone. */
  readonly showPaste: boolean;
}

/** The yellow drop zone of the site, for one image, with its button and the example. */
function ImageDrop({ onFile, onExample, busy, showPaste }: ImageDropProps): React.JSX.Element {
  const t = texts[useLocale()];
  const { dragging, handlers } = useFileDrop(onFile);
  return (
    // Dropping is a shortcut; the file input of the button does the same with a keyboard.
    <div
      className={`qr-drop${dragging ? ' is-dragging' : ''}${busy ? ' is-busy' : ''}`}
      {...handlers}
    >
      <svg className="qr-drop-bolt" viewBox="20 12 52 68" aria-hidden="true">
        <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
      </svg>
      <span className="qr-drop-icon">
        <Icon name="scan-code" size={26} strokeWidth={2.2} />
      </span>
      <h2 className="display-title">{t.read.drop}</h2>
      <p>{t.read.dropHint}</p>
      <div className="qr-drop-actions">
        <label className="btn btn-ink qr-drop-choose">
          <input
            className="visually-hidden"
            type="file"
            accept={IMAGE_TYPES}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              onFile(file);
            }}
          />
          <Icon name="upload" size={18} />
          {t.read.choose}
        </label>
        {showPaste && (
          <span className="qr-drop-or">
            {t.read.pasteWith} <span className="kbd">Ctrl V</span>
          </span>
        )}
      </div>
      <button type="button" className="qr-drop-sample" onClick={onExample}>
        {t.example}
      </button>
    </div>
  );
}

/** On a phone after a reading: the drop zone as one line, to read another image. */
function DropLine({
  onFile,
}: {
  readonly onFile: (file: File | undefined) => void;
}): React.JSX.Element {
  const t = texts[useLocale()].read;
  const { dragging, handlers } = useFileDrop(onFile);
  return (
    <label className={dragging ? 'qr-drop-line is-dragging' : 'qr-drop-line'} {...handlers}>
      <input
        className="visually-hidden"
        type="file"
        accept={IMAGE_TYPES}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          onFile(file);
        }}
      />
      <span className="qr-drop-line-icon">
        <Icon name="upload" size={18} strokeWidth={2.2} />
      </span>
      {t.chooseAnother}
    </label>
  );
}

interface CameraViewProps {
  readonly camera: CameraSession;
  readonly state: CameraState;
  readonly decoder: QrDecoder;
  readonly onChoose: () => void;
  readonly onFound: (texts: readonly string[]) => void;
}

/** The live camera (A16): the video and its viewfinder; the stop button is in the tool bar. */
function CameraView({
  camera,
  state,
  decoder,
  onChoose,
  onFound,
}: CameraViewProps): React.JSX.Element {
  const t = texts[useLocale()];
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onFound);
  useEffect(() => {
    found.current = onFound;
  });
  const on = state.status === 'on';
  const pickerId = useId();
  const cameras = state.status === 'on' || state.status === 'starting' ? state.cameras : [];
  const cameraId =
    state.status === 'on' || state.status === 'starting' ? state.cameraId : undefined;

  useEffect(() => {
    camera.attach(video.current);
    return () => {
      camera.attach(null);
    };
  }, [camera]);

  useEffect(() => {
    if (!on) {
      return undefined;
    }
    void video.current?.play().catch(() => undefined);
    const scanner = new FrameScanner({
      grab: frameGrabber(() => video.current),
      decoder,
      onFound: (texts) => {
        found.current(texts);
      },
    });
    scanner.start();
    return () => {
      scanner.stop();
    };
  }, [on, decoder]);

  return (
    <>
      <div className="qr-camera">
        <video
          ref={video}
          className="qr-camera-video"
          muted
          playsInline
          aria-label={t.camera.view}
        />
        <div className="qr-viewfinder" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        {/* The light of spec § 7: a word, not only a dot. Announced by the view's status. */}
        <p className={on ? 'qr-camera-live' : 'qr-camera-live is-starting'}>
          {on ? t.camera.live : t.camera.starting}
        </p>
      </div>
      <div className="qr-camera-below">
        {cameras.length > 1 && (
          <div className="qr-field">
            <label htmlFor={pickerId}>{t.camera.picker}</label>
            <span className="qr-select">
              <select
                id={pickerId}
                value={cameraId ?? ''}
                onChange={(event) => {
                  void camera.choose(event.target.value);
                }}
              >
                {cameras.map((choice, index) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.label === '' ? t.camera.cameraNumber(index + 1) : choice.label}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={16} />
            </span>
          </div>
        )}
        <button type="button" className="btn btn-ghost" onClick={onChoose}>
          <Icon name="upload" size={18} />
          {t.read.choose}
        </button>
      </div>
    </>
  );
}

/** E16: the camera was refused; importing an image stays possible. */
function BlockedCamera({ onRetry }: { readonly onRetry: () => void }): React.JSX.Element {
  const t = texts[useLocale()].camera;
  return (
    <div className="qr-blocked" role="alert">
      <span className="qr-blocked-icon">
        <Icon name="camera" size={26} />
      </span>
      <h3 className="display-title">{t.blocked}</h3>
      <p>{t.blockedText}</p>
      <ol>
        {t.blockedSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <button type="button" className="btn btn-ink" onClick={onRetry}>
        {t.retry}
      </button>
    </div>
  );
}

interface ResultPanelProps {
  readonly state: ReaderState;
  readonly limits: QrLimits;
  readonly actions: ResultActions;
  /** The camera films: an empty card waits on the right. */
  readonly live: boolean;
  readonly onCamera: () => void;
  /** Takes the focus when a result comes. */
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
}

/** The results card: reading, one code, several codes, none, or an error; nothing before. */
function ResultPanel({
  state,
  limits,
  actions,
  live,
  onCamera,
  headingRef,
}: ResultPanelProps): React.JSX.Element | null {
  const locale = useLocale();
  const t = texts[locale];
  const headingId = useId();
  const [current, setCurrent] = useState(0);
  const [slow, setSlow] = useState(false);
  const image = state.status === 'found' ? state.image : undefined;
  const url = useObjectUrl(image?.file);

  // A new result starts on its first code.
  const [shownState, setShownState] = useState(state);
  if (shownState !== state) {
    setShownState(state);
    setCurrent(0);
    setSlow(false);
  }

  useEffect(() => {
    if (state.status !== 'reading') {
      return undefined;
    }
    const timer = setTimeout(() => {
      setSlow(true);
    }, READING_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);

  if (state.status === 'none') {
    return (
      <section className="qr-results qr-no-code" aria-labelledby={headingId} role="status">
        <div className="qr-no-code-head">
          <span className="qr-no-code-icon">
            <Icon name="search" size={22} />
          </span>
          <h2 ref={headingRef} id={headingId} className="display-title" tabIndex={-1}>
            {t.read.none}
          </h2>
        </div>
        <div className="qr-read-source">
          <span className="qr-read-thumb is-empty" aria-hidden="true" />
          <span className="qr-read-source-name">
            <strong>{state.fileName}</strong>
            <span>{t.read.readInFull}</span>
          </span>
        </div>
        <ul>
          {t.read.noneTips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
        <div className="qr-read-actions">
          <button type="button" className="btn btn-ghost btn-small" onClick={onCamera}>
            <Icon name="camera" size={18} />
            {t.read.tryCamera}
          </button>
        </div>
      </section>
    );
  }

  if (state.status === 'found' && state.items.length > 1) {
    const item = state.items[current];
    return (
      <section className="qr-results" aria-labelledby={headingId}>
        <div className="qr-results-head">
          <h2 ref={headingRef} id={headingId} className="display-title" tabIndex={-1}>
            {t.read.codes(new Intl.NumberFormat(locale).format(state.items.length))}
          </h2>
          {state.image?.file instanceof File && (
            <span className="qr-results-file">{state.image.file.name}</span>
          )}
        </div>
        {state.image !== undefined && (
          <ReadPhoto url={url} image={state.image} items={state.items} current={current} />
        )}
        <CodeList items={state.items} current={current} onSelect={setCurrent} actions={actions} />
        {item !== undefined && item.scanned.kind !== 'text' && (
          <div className="qr-code-detail">
            <div className="qr-results-head">
              <span className="qr-code-number">{current + 1}</span>
              <TypeBadge kind={item.scanned.kind} />
            </div>
            <ScanDetail key={current} scanned={item.scanned} actions={actions} />
          </div>
        )}
      </section>
    );
  }

  if (state.status === 'found') {
    const [item] = state.items;
    return (
      <section className="qr-results" aria-labelledby={headingId}>
        {/* The source line says it all on screen; the heading takes the focus (spec § 7). */}
        <h2 ref={headingRef} id={headingId} className="visually-hidden" tabIndex={-1}>
          {t.read.result}
        </h2>
        <div className="qr-read-source" role="status">
          <ReadThumb url={url} image={state.image} box={item?.box} />
          <span className="qr-read-source-name">
            {state.image?.file instanceof File && <strong>{state.image.file.name}</strong>}
            <span>{state.source === 'camera' ? t.read.byCamera : t.read.found}</span>
          </span>
          {item !== undefined && <TypeBadge kind={item.scanned.kind} />}
        </div>
        {item !== undefined && <ScanDetail scanned={item.scanned} actions={actions} />}
      </section>
    );
  }

  if (state.status === 'failed') {
    return (
      <section className="qr-results" aria-labelledby={headingId}>
        <h2 ref={headingRef} id={headingId} className="display-title" tabIndex={-1}>
          {t.read.result}
        </h2>
        <p className="qr-error" role="alert">
          {messageFor(state.error, limits, locale)}
        </p>
      </section>
    );
  }

  if (state.status === 'reading' && slow) {
    return (
      <section className="qr-results" aria-label={t.read.result}>
        <p className="qr-reading" role="status">
          {t.read.reading}
        </p>
      </section>
    );
  }

  // While the camera films, an empty card holds the place of the result, with no text.
  return live ? <div className="qr-results-empty" aria-hidden="true" /> : null;
}
