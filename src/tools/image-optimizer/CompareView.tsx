import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { OutputFormats } from '../../engines/image/OutputFormats';
import { Icon } from '../../ui/icons';
import { numbersFor } from './format';
import type { ImageItem } from './ImageOptimizerSession';
import { FORMAT_NAMES, texts } from './texts';
import { useBlobImage } from './useObjectUrl';

type Zoom = 'fit' | 'actual';

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** Keys of the divider (A1): arrows 5 %, Shift + arrows 25 %, Home and End. */
function nextPosition(event: KeyboardEvent, position: number): number | undefined {
  const step = event.shiftKey ? 25 : 5;
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return clamp(position - step, 0, 100);
    case 'ArrowRight':
    case 'ArrowUp':
      return clamp(position + step, 0, 100);
    case 'Home':
      return 0;
    case 'End':
      return 100;
    default:
      return undefined;
  }
}

interface CompareViewProps {
  readonly item: ImageItem;
  /** Whether the result was made with the current settings. */
  readonly fresh: boolean;
  /** "Preparing the AVIF encoder…", "Working on the image…", a failure, or nothing. */
  readonly status: string;
  readonly compact: boolean;
}

/**
 * Before and after (spec A1): the original on the left of the divider, the result on its right.
 * "Fit" shows the whole image; "Actual size" shows the pixels at 100 % around the middle, or
 * around the point clicked. Both images come from `blob:` addresses of this tab.
 */
export function CompareView({ item, fresh, status, compact }: CompareViewProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale].compare;
  const numbers = numbersFor(locale);
  const zoomName = useId();
  const [position, setPosition] = useState(50);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  const frame = useRef<HTMLDivElement>(null);
  const dragging = useRef<'divider' | 'pan' | undefined>(undefined);
  const pressed = useRef<{ x: number; y: number; moved: boolean }>({ x: 0, y: 0, moved: false });
  const { result } = item;
  const original = useBlobImage(item.file);
  const output = useBlobImage(
    result?.bytes,
    result === undefined ? '' : OutputFormats.mimeType(result.format),
  );
  const shownSize = result
    ? { width: result.width, height: result.height }
    : (item.image?.size ?? { width: 4, height: 3 });
  const ratio = shownSize.width / shownSize.height;
  const tag =
    result === undefined
      ? undefined
      : t.tag(
          FORMAT_NAMES[result.format],
          // The quality this result was written with, not the setting moved since.
          result.format === 'png' || result.kept || item.quality === undefined
            ? undefined
            : numbers.percent(item.quality),
        );

  function positionAt(clientX: number): void {
    const box = frame.current?.getBoundingClientRect();
    if (box !== undefined && box.width > 0) {
      setPosition(clamp(((clientX - box.left) / box.width) * 100, 0, 100));
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>): void {
    const onHandle = (event.target as Element).closest('.img-compare-handle') !== null;
    dragging.current = zoom === 'actual' && !onHandle ? 'pan' : 'divider';
    pressed.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (dragging.current === 'divider') {
      positionAt(event.clientX);
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>): void {
    if (dragging.current === 'divider') {
      positionAt(event.clientX);
    } else if (dragging.current === 'pan') {
      const dx = event.clientX - pressed.current.x;
      const dy = event.clientY - pressed.current.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        pressed.current = { x: event.clientX, y: event.clientY, moved: true };
        setFocus((current) => ({
          x: clamp(current.x - dx / shownSize.width, 0, 1),
          y: clamp(current.y - dy / shownSize.height, 0, 1),
        }));
      }
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>): void {
    // A click without moving, in actual size, centres the point clicked.
    if (dragging.current === 'pan' && !pressed.current.moved) {
      const box = frame.current?.getBoundingClientRect();
      if (box !== undefined) {
        setFocus((current) => ({
          x: clamp(current.x + (event.clientX - box.left - box.width / 2) / shownSize.width, 0, 1),
          y: clamp(current.y + (event.clientY - box.top - box.height / 2) / shownSize.height, 0, 1),
        }));
      }
    }
    dragging.current = undefined;
  }

  const imageStyle: React.CSSProperties | undefined =
    zoom === 'actual'
      ? {
          width: `${String(shownSize.width)}px`,
          height: `${String(shownSize.height)}px`,
          left: `calc(50% - ${String(focus.x * shownSize.width)}px)`,
          top: `calc(50% - ${String(focus.y * shownSize.height)}px)`,
        }
      : undefined;

  return (
    <div className={compact ? 'img-stage is-compact' : 'img-stage'}>
      <div className="img-compare-area">
        <div
          ref={frame}
          className={`img-compare checker${zoom === 'actual' ? ' is-actual' : ''}`}
          style={{ '--ratio': String(ratio) } as React.CSSProperties}
          role="group"
          aria-label={t.group}
          tabIndex={-1}
          data-focus="compare"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragging.current = undefined;
          }}
        >
          {<img ref={original} alt={t.original} style={imageStyle} draggable={false} />}
          {result !== undefined && (
            <img
              ref={output}
              className={fresh ? 'img-after' : 'img-after is-stale'}
              alt={t.result}
              style={{ ...imageStyle, clipPath: `inset(0 0 0 ${String(position)}%)` }}
              draggable={false}
            />
          )}
          {result !== undefined && (
            <>
              <span
                className="img-compare-line"
                style={{ left: `${String(position)}%` }}
                aria-hidden="true"
              />
              <span
                className="img-compare-handle"
                style={{ left: `${String(position)}%` }}
                role="slider"
                tabIndex={0}
                aria-label={t.slider}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(position)}
                aria-valuetext={`${String(Math.round(position))} %`}
                onKeyDown={(event) => {
                  const next = nextPosition(event, position);
                  if (next !== undefined) {
                    event.preventDefault();
                    setPosition(next);
                  }
                }}
              >
                <Icon name="arrows" size={20} />
              </span>
            </>
          )}
          <span className="img-compare-tag">{t.original}</span>
          {tag !== undefined && <span className="img-compare-tag is-after">{tag}</span>}
        </div>
      </div>
      <p className="img-status">{status}</p>
      {!compact && (
        <fieldset className="img-stage-tools">
          <legend className="visually-hidden">{t.view}</legend>
          <div className="img-seg">
            {(['fit', 'actual'] as const).map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name={zoomName}
                  checked={zoom === option}
                  onChange={() => {
                    setZoom(option);
                    setFocus({ x: 0.5, y: 0.5 });
                  }}
                />
                {option === 'fit' ? t.fit : t.actual}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
