import { useId, type DragEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ImageError } from '../../engines/image/ImageError';
import type { SourceFormat } from '../../engines/image/ImageInspector';
import { Icon } from '../../ui/icons';
import { numbersFor } from './format';
import { refusalSentence } from './messages';
import { texts } from './texts';

interface EmptyDropProps {
  readonly formats: readonly SourceFormat[];
  readonly refusals: readonly ImageError[];
  readonly leftOut: number;
  readonly exampleFailed: boolean;
  readonly dragging: boolean;
  readonly dropHandlers: {
    readonly onDragOver: (event: DragEvent<HTMLElement>) => void;
    readonly onDragLeave: (event: DragEvent<HTMLElement>) => void;
    readonly onDrop: (event: DragEvent<HTMLElement>) => void;
  };
  readonly onFiles: (files: File[]) => void;
  readonly onExample: () => void;
}

/** The empty screen (mockup, "Empty"): one drop zone in the middle, as on Jellykit. */
export function EmptyDrop({
  formats,
  refusals,
  leftOut,
  exampleFailed,
  dragging,
  dropHandlers,
  onFiles,
  onExample,
}: EmptyDropProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const titleId = useId();
  return (
    <div className="img-empty">
      <section
        className={dragging ? 'img-drop is-dragging' : 'img-drop'}
        aria-labelledby={titleId}
        {...dropHandlers}
      >
        <svg className="img-drop-bolt" viewBox="20 12 52 68" aria-hidden="true">
          <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
        </svg>
        <span className="img-drop-icon" aria-hidden="true">
          <Icon name="image" size={28} />
        </span>
        <h2 id={titleId} className="display-title">
          {t.empty.title}
        </h2>
        <p>{t.empty.formats(formats)}</p>
        <div className="img-drop-actions">
          <label className="btn img-drop-choose">
            <input
              type="file"
              className="visually-hidden"
              accept="image/*,.avif,.svg,.heic,.heif"
              multiple
              data-testid="image-file-input"
              data-focus="add"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = '';
                if (files.length > 0) {
                  onFiles(files);
                }
              }}
            />
            <Icon name="upload" size={18} />
            {t.empty.choose}
          </label>
          <span className="img-drop-or">
            {t.empty.orPaste} <kbd className="kbd">Ctrl V</kbd>
          </span>
        </div>
        <button type="button" className="img-drop-sample" onClick={onExample}>
          {t.empty.example}
        </button>
      </section>
      <div className="img-refusals">
        {refusals.map((error, index) => (
          <p key={index}>{refusalSentence(locale, error)}</p>
        ))}
        {leftOut > 0 && <p>{t.leftOut(numbersFor(locale).number(leftOut))}</p>}
        {exampleFailed && <p>{t.empty.exampleFailed}</p>}
      </div>
    </div>
  );
}
