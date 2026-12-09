import { useEffect, useId, useRef, useState } from 'react';

import type { Point, Rect } from '../../engines/pdf/content/Geometry';
import { Icon } from '../../ui/icons';
import { screenBox, svgMatrix, toPdf, type ViewTransform } from '../pdf-editor/geometry';
import type { PageFrame, PdfView } from '../pdf-editor/pdfView';
import { travelled } from '../pdf-editor/touchGestures';
import type { ZoneItem } from './redactState';
import {
  centredZone,
  dragCorner,
  growWithin,
  isZone,
  moveWithin,
  rectBetween,
  type Corner,
} from './zoneGeometry';

/** What a press on the page does: choose a zone, or draw one; nothing once the file is made. */
export type StageMode = 'select' | 'zone' | 'locked';

/** An occurrence of the searched text, framed on the page: ticked ones will be hidden. */
export interface HitMark {
  readonly id: string;
  readonly rects: readonly Rect[];
  readonly ticked: boolean;
}

/** How long a finger rests before it draws instead of scrolling (D-059). */
export const PRESS_MS = 450;

/** The id of the page in view: the tool gives it the focus back. */
export const REDACT_PAGE_ID = 'rd-page';

const CORNERS: readonly Corner[] = ['nw', 'ne', 'sw', 'se'];

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  // PDF space goes up.
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

export interface PageGeometry {
  readonly transform: ViewTransform;
  /** The whole page, in PDF units. */
  readonly box: Rect;
}

interface RedactStageProps {
  readonly view: PdfView;
  readonly page: number;
  readonly scale: number;
  readonly frame: PageFrame;
  readonly label: string;
  readonly keysHint: string;
  readonly mode: StageMode;
  /** The zones of this page. */
  readonly zones: readonly ZoneItem[];
  readonly hits: readonly HitMark[];
  readonly selectedId: string | undefined;
  readonly zoneLabel: (index: number) => string;
  readonly removeLabel: string;
  readonly onSelect: (id: string | undefined) => void;
  readonly onAdd: (rect: Rect) => void;
  readonly onChange: (id: string, rect: Rect, merge: boolean) => void;
  readonly onRemove: (id: string) => void;
  readonly onGeometry: (geometry: PageGeometry) => void;
}

/** A drag in progress: a zone drawn, or a zone moved or resized (shown, not yet kept). */
type Live =
  | { readonly kind: 'draw'; readonly from: Point; readonly to: Point }
  | { readonly kind: 'edit'; readonly id: string; readonly rect: Rect };

interface EditStart {
  readonly id: string;
  readonly how: 'move' | Corner;
  readonly origin: Rect;
  readonly start: Point;
}

/**
 * One page of the document: the drawing of pdf.js, the frames of the search, and the zones
 * as buttons over it, so that each can be reached, moved, resized and removed with the keyboard
 * as well as with a pointer (spec § 5). A zone is drawn with a drag; on a phone, a finger
 * must rest first so that scrolling still works (D-059).
 */
export function RedactStage(props: RedactStageProps): React.JSX.Element {
  const { view, page, scale, frame, mode, zones, hits, selectedId } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const pageElement = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState<PageGeometry | undefined>(undefined);
  const [live, setLive] = useState<Live | undefined>(undefined);
  const hintId = useId();
  const edit = useRef<EditStart | null>(null);
  const press = useRef<{ id: number; from: Point; timer: number | undefined; armed: boolean }>({
    id: -1,
    from: { x: 0, y: 0 },
    timer: undefined,
    armed: false,
  });
  const onGeometry = useRef(props.onGeometry);
  useEffect(() => {
    onGeometry.current = props.onGeometry;
  });

  useEffect(() => {
    let current = true;
    const element = canvas.current;
    if (element === null) {
      return undefined;
    }
    view.render(page, element, scale).then(
      (transform) => {
        if (current) {
          const width = frame.width * scale;
          const height = frame.height * scale;
          const next: PageGeometry = {
            transform,
            box: rectBetween(
              toPdf(transform, { x: 0, y: 0 }),
              toPdf(transform, { x: width, y: height }),
            ),
          };
          setGeometry(next);
          onGeometry.current(next);
        }
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [view, page, scale, frame.width, frame.height]);

  // A finger that rests to draw must not also scroll: the browser asks for that on touchmove.
  useEffect(() => {
    const element = pageElement.current;
    if (element === null) {
      return undefined;
    }
    function holdScroll(event: TouchEvent): void {
      if (press.current.armed && event.cancelable) {
        event.preventDefault();
      }
    }
    element.addEventListener('touchmove', holdScroll, { passive: false });
    return () => {
      element.removeEventListener('touchmove', holdScroll);
    };
  }, []);

  const width = frame.width * scale;
  const height = frame.height * scale;
  const transform = geometry?.transform;
  const box = geometry?.box;

  function pointOf(event: React.PointerEvent): Point | undefined {
    const rect = pageElement.current?.getBoundingClientRect();
    if (rect === undefined || transform === undefined) {
      return undefined;
    }
    return toPdf(transform, { x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  function cancelPress(): void {
    window.clearTimeout(press.current.timer);
    press.current = { id: -1, from: { x: 0, y: 0 }, timer: undefined, armed: false };
  }

  // --- Drawing a zone on the page ---
  function layerDown(event: React.PointerEvent<SVGSVGElement>): void {
    if (mode === 'locked') {
      return;
    }
    const point = pointOf(event);
    if (point === undefined || event.button !== 0) {
      return;
    }
    if (mode === 'select') {
      props.onSelect(undefined);
      return;
    }
    if (event.pointerType === 'touch') {
      cancelPress();
      const client = { x: event.clientX, y: event.clientY };
      const target = event.currentTarget;
      const pointerId = event.pointerId;
      press.current = {
        id: pointerId,
        from: client,
        armed: false,
        timer: window.setTimeout(() => {
          press.current.armed = true;
          setLive({ kind: 'draw', from: point, to: point });
          target.setPointerCapture(pointerId);
        }, PRESS_MS),
      };
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setLive({ kind: 'draw', from: point, to: point });
  }

  function layerMove(event: React.PointerEvent<SVGSVGElement>): void {
    if (event.pointerType === 'touch' && !press.current.armed) {
      if (travelled(press.current.from, { x: event.clientX, y: event.clientY })) {
        // The finger moved first: it scrolls.
        cancelPress();
      }
      return;
    }
    const point = pointOf(event);
    if (live?.kind === 'draw' && point !== undefined) {
      setLive({ ...live, to: point });
    }
  }

  function layerUp(): void {
    const drawn = live?.kind === 'draw' ? rectBetween(live.from, live.to) : undefined;
    cancelPress();
    setLive(undefined);
    if (drawn !== undefined && box !== undefined) {
      const inside = {
        x0: Math.max(box.x0, drawn.x0),
        y0: Math.max(box.y0, drawn.y0),
        x1: Math.min(box.x1, drawn.x1),
        y1: Math.min(box.y1, drawn.y1),
      };
      if (isZone(inside)) {
        props.onAdd(inside);
      }
    }
  }

  function layerCancel(): void {
    cancelPress();
    setLive(undefined);
  }

  // --- Moving and resizing a zone with a pointer ---
  function editDown(event: React.PointerEvent, zone: ZoneItem, how: 'move' | Corner): void {
    event.stopPropagation();
    const start = pointOf(event);
    if (start === undefined || event.button !== 0 || mode === 'locked') {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    edit.current = { id: zone.id, how, origin: zone.rect, start };
    props.onSelect(zone.id);
  }

  function editMove(event: React.PointerEvent): void {
    const started = edit.current;
    const point = pointOf(event);
    if (started === null || point === undefined || box === undefined) {
      return;
    }
    const rect =
      started.how === 'move'
        ? moveWithin(started.origin, point.x - started.start.x, point.y - started.start.y, box)
        : dragCorner(started.origin, started.how, point, box);
    setLive({ kind: 'edit', id: started.id, rect });
  }

  function editUp(): void {
    const started = edit.current;
    edit.current = null;
    if (started !== null && live?.kind === 'edit' && live.id === started.id && isZone(live.rect)) {
      props.onChange(started.id, live.rect, false);
    }
    setLive(undefined);
  }

  // --- Keys ---
  function pageKey(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.target !== event.currentTarget || box === undefined) {
      return;
    }
    if (event.key === 'Enter' && mode === 'zone') {
      event.preventDefault();
      props.onAdd(centredZone(box));
    }
  }

  function zoneKey(event: React.KeyboardEvent, zone: ZoneItem): void {
    if (box === undefined) {
      return;
    }
    const arrow = ARROWS[event.key];
    if (arrow !== undefined && mode !== 'locked') {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const [dx, dy] = [arrow[0] * step, arrow[1] * step];
      props.onChange(
        zone.id,
        event.altKey ? growWithin(zone.rect, dx, dy, box) : moveWithin(zone.rect, dx, dy, box),
        event.repeat,
      );
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      props.onRemove(zone.id);
    } else if (event.key === 'Escape' && selectedId === zone.id) {
      event.preventDefault();
      event.stopPropagation();
      props.onSelect(undefined);
      pageElement.current?.focus();
    }
  }

  const shown = zones.map((zone) =>
    live?.kind === 'edit' && live.id === zone.id ? { ...zone, rect: live.rect } : zone,
  );

  return (
    // The page is a group of its own: Enter on it adds a zone, Tab goes into the zones.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={pageElement}
      id={REDACT_PAGE_ID}
      className="ed-page rd-page"
      style={{ width, height }}
      role="application"
      aria-label={props.label}
      aria-describedby={hintId}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      onKeyDown={pageKey}
    >
      <span id={hintId} className="visually-hidden">
        {props.keysHint}
      </span>
      <canvas
        ref={canvas}
        className="ed-page-canvas"
        style={{ width, height }}
        aria-hidden="true"
      />
      <svg
        className={`ed-page-layer rd-layer is-${mode === 'zone' ? 'rect' : 'select'}`}
        width={width}
        height={height}
        role="img"
        aria-label={props.label}
        onPointerDown={layerDown}
        onPointerMove={layerMove}
        onPointerUp={layerUp}
        onPointerCancel={layerCancel}
        // The page takes no focus from a field being typed in.
        onMouseDown={(event) => {
          event.preventDefault();
        }}
      >
        {transform !== undefined && (
          <g transform={svgMatrix(transform)}>
            {hits.flatMap((hit) =>
              hit.rects.map((rect, index) => (
                <rect
                  key={`${hit.id}-${String(index)}`}
                  className={hit.ticked ? 'ed-word-frame' : 'rd-hit-off'}
                  x={rect.x0}
                  y={rect.y0}
                  width={rect.x1 - rect.x0}
                  height={rect.y1 - rect.y0}
                />
              )),
            )}
            {live?.kind === 'draw' && (
              <rect
                className="ed-drag-box"
                x={Math.min(live.from.x, live.to.x)}
                y={Math.min(live.from.y, live.to.y)}
                width={Math.abs(live.to.x - live.from.x)}
                height={Math.abs(live.to.y - live.from.y)}
              />
            )}
          </g>
        )}
      </svg>
      {transform !== undefined &&
        mode !== 'locked' &&
        shown.map((zone, index) => {
          const placed = screenBox(transform, zone.rect);
          const selected = zone.id === selectedId;
          return (
            <div
              key={zone.id}
              className={`rd-zone${selected ? ' is-selected' : ''}`}
              style={placed}
            >
              <button
                type="button"
                className="rd-zone-body"
                aria-label={props.zoneLabel(index + 1)}
                aria-pressed={selected}
                onClick={() => {
                  props.onSelect(zone.id);
                }}
                onPointerDown={(event) => {
                  editDown(event, zone, 'move');
                }}
                onPointerMove={editMove}
                onPointerUp={editUp}
                onPointerCancel={editUp}
                onKeyDown={(event) => {
                  zoneKey(event, zone);
                }}
              />
              {selected && (
                <>
                  <button
                    type="button"
                    className="rd-zone-remove"
                    aria-label={props.removeLabel}
                    onClick={() => {
                      props.onRemove(zone.id);
                      pageElement.current?.focus();
                    }}
                  >
                    <Icon name="close" size={14} />
                  </button>
                  {CORNERS.map((corner) => (
                    <span
                      key={corner}
                      role="presentation"
                      className={`rd-handle is-${corner}`}
                      onPointerDown={(event) => {
                        editDown(event, zone, corner);
                      }}
                      onPointerMove={editMove}
                      onPointerUp={editUp}
                      onPointerCancel={editUp}
                    />
                  ))}
                </>
              )}
            </div>
          );
        })}
    </div>
  );
}
