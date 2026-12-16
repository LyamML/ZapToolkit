import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import {
  clampLine,
  LINE_MARGIN,
  planSymmetry,
  type SymmetrySettings,
} from '../../engines/image/Symmetry';
import { Icon } from '../../ui/icons';
import type { OpenedImage, SymmetryImaging } from './imaging';
import { texts } from './texts';

/** The lines a pointer moves. In "both", a handle moves its own line, the image moves both. */
interface Dragged {
  readonly column: boolean;
  readonly row: boolean;
}

/** Keys of a line: arrows 1 %, Shift + arrows 10 %, Home and End. */
function nextPosition(event: KeyboardEvent, position: number): number | undefined {
  const step = event.shiftKey ? 0.1 : 0.01;
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      return clampLine(position - step);
    case 'ArrowRight':
    case 'ArrowDown':
      return clampLine(position + step);
    case 'Home':
      return clampLine(0);
    case 'End':
      return clampLine(1);
    default:
      return undefined;
  }
}

const percent = (share: number): string => `${String(share * 100)}%`;

interface SymmetryStageProps {
  readonly image: OpenedImage;
  readonly imaging: SymmetryImaging;
  readonly settings: SymmetrySettings;
  readonly status: string;
  readonly onMove: (lines: { readonly column?: number; readonly row?: number }) => void;
}

/** The mirrored image, live, with its line to slide: the divider of the image optimizer. */
export function SymmetryStage({
  image,
  imaging,
  settings,
  status,
  onMove,
}: SymmetryStageProps): React.JSX.Element {
  const t = texts[useLocale()];
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dragged = useRef<Dragged | undefined>(undefined);
  const { axis, column, row } = settings;
  const { width, height } = image.size;
  const crop = planSymmetry(image.size, settings).frame;

  useEffect(() => {
    if (canvas.current !== null) {
      imaging.paint(canvas.current, image, settings);
    }
  }, [imaging, image, settings]);

  function moveTo(event: PointerEvent): void {
    const box = frame.current?.getBoundingClientRect();
    const lines = dragged.current;
    if (lines === undefined || box === undefined || box.width === 0 || box.height === 0) {
      return;
    }
    onMove({
      ...(lines.column ? { column: clampLine((event.clientX - box.left) / box.width) } : {}),
      ...(lines.row ? { row: clampLine((event.clientY - box.top) / box.height) } : {}),
    });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) {
      return;
    }
    const handle = (event.target as Element).closest<HTMLElement>('[data-line]')?.dataset['line'];
    dragged.current = {
      column: axis !== 'horizontal' && handle !== 'row',
      row: axis !== 'vertical' && handle !== 'column',
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    moveTo(event);
  }

  function release(): void {
    dragged.current = undefined;
  }

  const line = (kind: 'column' | 'row'): React.JSX.Element => {
    const { position } = kind === 'column' ? column : row;
    const style = kind === 'column' ? { left: percent(position) } : { top: percent(position) };
    const value = Math.round(position * 100);
    return (
      <>
        <span
          className={`img-compare-line${kind === 'row' ? ' sym-line-row' : ''}`}
          style={style}
          aria-hidden="true"
        />
        <span
          className={`img-compare-handle sym-handle-${kind}`}
          style={style}
          data-line={kind}
          role="slider"
          tabIndex={0}
          aria-label={kind === 'column' ? t.columnSlider : t.rowSlider}
          aria-orientation={kind === 'column' ? 'horizontal' : 'vertical'}
          aria-valuemin={LINE_MARGIN * 100}
          aria-valuemax={100 - LINE_MARGIN * 100}
          aria-valuenow={value}
          aria-valuetext={`${String(value)} %`}
          onKeyDown={(event) => {
            const next = nextPosition(event, position);
            if (next !== undefined) {
              event.preventDefault();
              onMove({ [kind]: next });
            }
          }}
        >
          <Icon name="arrows" size={20} />
        </span>
      </>
    );
  };

  const keptRight = axis !== 'horizontal' && column.keep === 'end';
  const keptBottom = axis !== 'vertical' && row.keep === 'end';
  return (
    <div className="img-stage">
      <div className="img-compare-area">
        <div
          ref={frame}
          className={`img-compare checker sym-frame sym-${axis}`}
          style={{ '--ratio': String(width / height) } as React.CSSProperties}
          role="group"
          aria-label={t.preview}
          onPointerDown={onPointerDown}
          onPointerMove={moveTo}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <canvas ref={canvas} aria-hidden="true" />
          {(crop.width < width || crop.height < height) && (
            <span
              className="sym-crop"
              data-testid="symmetry-crop"
              style={{
                left: percent(crop.x / width),
                top: percent(crop.y / height),
                width: percent(crop.width / width),
                height: percent(crop.height / height),
              }}
            />
          )}
          {axis !== 'horizontal' && line('column')}
          {axis !== 'vertical' && line('row')}
          <span
            className={`img-compare-tag${keptRight ? ' is-after' : ''}${keptBottom ? ' sym-tag-bottom' : ''}`}
          >
            {t.kept}
          </span>
        </div>
      </div>
      <p className="img-status">{status}</p>
    </div>
  );
}
