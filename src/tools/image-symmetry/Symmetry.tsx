import { useEffect, useId, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { ImageError } from '../../engines/image/ImageError';
import { ImageOutputName } from '../../engines/image/ImageOutputName';
import { OutputFormats } from '../../engines/image/OutputFormats';
import type { SymmetrySettings } from '../../engines/image/Symmetry';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { refusalSentence } from '../image-optimizer/messages';
import { IMAGE_SYMMETRY_ID } from './definition';
import type { OpenedImage, SymmetryImaging } from './imaging';
import { SymmetryPanel } from './SymmetryPanel';
import { SymmetryStage } from './SymmetryStage';
import { texts } from './texts';

const START: SymmetrySettings = {
  axis: 'vertical',
  column: { position: 0.5, keep: 'start' },
  row: { position: 0.5, keep: 'start' },
  even: false,
};

/** Where Ctrl V pastes text, not an image: the search of the site, for one. */
const TEXT_FIELDS =
  'input:not([type=radio], [type=checkbox], [type=file]), textarea, [contenteditable]';

/** What the status line says; an error keeps its code, so it follows the language. */
type Notice = 'opening' | 'opened' | 'writing' | 'onlyFirst' | 'exampleFailed' | ImageError;

interface SymmetryProps {
  readonly imaging: SymmetryImaging;
  /** The example photo, served by the site. */
  readonly loadExample: () => Promise<File>;
}

/** One image with a mirror line slid over it: the side kept is reflected on the other, live. */
export function Symmetry({ imaging, loadExample }: SymmetryProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const titleId = useId();
  const [image, setImage] = useState<OpenedImage | undefined>();
  const [settings, setSettings] = useState(START);
  const [notice, setNotice] = useState<Notice | undefined>();
  const picker = useRef<HTMLInputElement>(null);
  /** The latest file asked for: a slower one opened before it is dropped. */
  const request = useRef(0);

  // The pixels of an image are freed when another takes its place, or when the page closes.
  useEffect(
    () => () => {
      if (image !== undefined) {
        imaging.close(image);
      }
    },
    [image, imaging],
  );
  useEffect(
    () => () => {
      request.current += 1;
    },
    [],
  );

  async function open(files: readonly File[]): Promise<void> {
    const [file] = files;
    if (file === undefined) {
      return;
    }
    request.current += 1;
    const mine = request.current;
    setNotice('opening');
    try {
      const opened = await imaging.open(file);
      if (request.current !== mine) {
        imaging.close(opened);
        return;
      }
      setImage(opened);
      setSettings((current) => ({
        ...current,
        column: { ...current.column, position: 0.5 },
        row: { ...current.row, position: 0.5 },
      }));
      setNotice(files.length > 1 ? 'onlyFirst' : 'opened');
    } catch (error) {
      if (request.current === mine) {
        setNotice(
          error instanceof ImageError
            ? error
            : new ImageError('unreadable', 'Not opened', { fileName: file.name, cause: error }),
        );
      }
    }
  }

  // An image pasted with Ctrl V anywhere on the page but in a text field.
  const openLatest = useRef(open);
  useEffect(() => {
    openLatest.current = open;
  });
  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      const files = [...(event.clipboardData?.files ?? [])];
      const inText = event.target instanceof Element && event.target.matches(TEXT_FIELDS);
      if (files.length > 0 && !inText) {
        event.preventDefault();
        void openLatest.current(files);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, []);

  const drop = useFileDrop((files) => void open(files), false);

  async function tryExample(): Promise<void> {
    try {
      await open([await loadExample()]);
    } catch {
      setNotice('exampleFailed'); // Offline, or the file is missing.
    }
  }

  async function download(opened: OpenedImage): Promise<void> {
    const mine = request.current;
    setNotice('writing');
    try {
      const { bytes, format } = await imaging.write(opened, settings);
      saveFile(
        bytes,
        ImageOutputName.for(opened.name, format, t.suffix),
        OutputFormats.mimeType(format),
      );
      if (request.current === mine) {
        setNotice(undefined);
      }
    } catch (error) {
      if (request.current === mine) {
        setNotice(
          error instanceof ImageError
            ? error
            : new ImageError('encode-failed', 'Not written', { cause: error }),
        );
      }
    }
  }

  function remove(): void {
    request.current += 1;
    setImage(undefined);
    setNotice(undefined);
    // The button pressed goes away with the image: the focus goes to the file button.
    requestAnimationFrame(() => picker.current?.focus());
  }

  let status = '';
  if (notice instanceof ImageError) {
    status = refusalSentence(locale, notice);
  } else if (notice === 'opened') {
    status = image === undefined ? '' : t.opened(image.name);
  } else if (notice !== undefined) {
    status = t[notice];
  }

  const fileInput = (
    <input
      ref={picker}
      type="file"
      className="visually-hidden"
      accept="image/*,.avif,.svg"
      data-testid="symmetry-file-input"
      onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = '';
        void open(files);
      }}
    />
  );

  return (
    <>
      <div className="img-tool">
        <ToolBand
          toolId={IMAGE_SYMMETRY_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="mirror"
          tint="blue"
        />
        <p className="visually-hidden" role="status" aria-atomic="true">
          {status}
        </p>
        {image === undefined ? (
          <div className="img-empty">
            <section
              className={drop.dragging ? 'img-drop is-dragging' : 'img-drop'}
              aria-labelledby={titleId}
              {...drop.handlers}
            >
              <svg className="img-drop-bolt" viewBox="20 12 52 68" aria-hidden="true">
                <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
              </svg>
              <span className="img-drop-icon" aria-hidden="true">
                <Icon name="mirror" size={28} />
              </span>
              <h2 id={titleId} className="display-title">
                {t.title}
              </h2>
              <p>{t.formats}</p>
              <div className="img-drop-actions">
                <label className="btn img-drop-choose">
                  {fileInput}
                  <Icon name="upload" size={18} />
                  {t.choose}
                </label>
                <span className="img-drop-or">
                  {t.orPaste} <kbd className="kbd">Ctrl V</kbd>
                </span>
              </div>
              <button type="button" className="img-drop-sample" onClick={() => void tryExample()}>
                {t.example}
              </button>
            </section>
            <div className="img-refusals">{status !== '' && <p>{status}</p>}</div>
          </div>
        ) : (
          <>
            <div className="img-toolbar">
              <span className="img-file-chip">
                <Icon name="image" size={18} />
                <span className="img-file-name">{image.name}</span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t.remove(image.name)}
                  onClick={remove}
                >
                  <Icon name="close" size={18} />
                </button>
              </span>
              <label className="btn btn-ghost btn-small sym-change">
                {fileInput}
                {t.change}
              </label>
              <div className="img-toolbar-actions">
                <button
                  type="button"
                  className="btn btn-accent"
                  disabled={notice === 'writing'}
                  onClick={() => void download(image)}
                >
                  <Icon name="download" size={18} />
                  {t.download}
                </button>
              </div>
            </div>
            <div className="img-work" {...drop.handlers}>
              <SymmetryStage
                image={image}
                imaging={imaging}
                settings={settings}
                status={notice === 'opened' ? '' : status}
                onMove={({ column, row }) => {
                  setSettings((current) => ({
                    ...current,
                    column: { ...current.column, position: column ?? current.column.position },
                    row: { ...current.row, position: row ?? current.row.position },
                  }));
                }}
              />
              <aside className="img-side" aria-label={t.settings}>
                <SymmetryPanel size={image.size} settings={settings} onChange={setSettings} />
              </aside>
            </div>
          </>
        )}
      </div>
      <div className="img-help">
        <ToolHelp steps={t.steps} tips={t.tips} />
      </div>
    </>
  );
}
