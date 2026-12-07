import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import type { Point, Rect } from '../../engines/pdf/content/Geometry';
import type { AnnotationEdit, Edit, TextStyle } from '../../engines/pdf/edit/EditPlan';
import { anchorPoint } from '../../engines/pdf/edit/LineAlignment';
import type {
  EditorWord,
  FieldSummary,
  FontSummary,
} from '../../engines/pdf/edit/PdfEditorDocument';
import { LINE_HEIGHT } from '../../engines/pdf/edit/TextPainter';
import { boundsOf, dragRect, screenFont } from './editTools';
import { hexColour, rectBetween, svgMatrix, toPdf, type ViewTransform } from './geometry';
import type { PageFrame, PdfView } from './pdfView';
import { pinchZoom, scrollToKeep, spreadOf, travelled } from './touchGestures';

/** What a press on the page does, from the tool in use. */
export type Gesture = 'select' | 'click' | 'rect' | 'line' | 'ink';

export interface PageStageProps {
  readonly view: PdfView;
  readonly page: number;
  readonly scale: number;
  readonly frame: PageFrame;
  readonly label: string;
  readonly edits: readonly Edit[];
  readonly words: readonly EditorWord[];
  readonly fonts: readonly FontSummary[];
  readonly fields: readonly FieldSummary[];
  readonly gesture: Gesture;
  readonly selectedId: string | undefined;
  /** Words to frame: the one under the pointer, a search result, the word being replaced. */
  readonly marked: readonly EditorWord[];
  readonly hoverable: boolean;
  /** Colour of the stroke being drawn (ink, shapes). */
  readonly strokeColour: string;
  readonly onPress: (point: Point, event: React.PointerEvent) => void;
  readonly onDoublePress: (point: Point) => void;
  /** Two fingers set a new zoom (D-062 § 4). */
  readonly onZoom: (scale: number) => void;
  readonly onMove: (id: string, dx: number, dy: number) => void;
  readonly onRect: (from: Point, to: Point) => void;
  readonly onInk: (points: readonly Point[]) => void;
  readonly onFieldClick: (name: string) => void;
  /** Reads a colour of the drawn page under a rectangle (for whiteout). */
  readonly onCanvas: (
    canvas: HTMLCanvasElement | null,
    transform: ViewTransform | undefined,
  ) => void;
  /** Inline editors, placed with the transform of the page. */
  readonly children?: (transform: ViewTransform) => ReactNode;
  /** What the keys do on the page, read by screen readers when it takes the focus. */
  readonly keysHint: string;
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  /** An image or a signature waiting to be placed: it follows the pointer (PDF units). */
  readonly ghost?: Ghost | undefined;
}

export interface Ghost {
  readonly width: number;
  readonly height: number;
  readonly bytes: Uint8Array;
  readonly format: 'png' | 'jpeg';
}

const SVG_ANCHORS = { left: 'start', centre: 'middle', right: 'end' } as const;

/** The id of the page in view: the editor gives it the focus back. */
export const PAGE_ID = 'ed-page';

/** One finger on the page, before it is known to pan or to tap. */
interface PanState {
  readonly id: number;
  readonly start: Point;
  last: Point;
  /** Where it touched, in PDF units: the point of a tap. */
  readonly point: Point;
  moved: boolean;
}

/** Two fingers down: their spread, the point between them, and the zoom they started from. */
interface PinchStart {
  readonly distance: number;
  readonly client: Point;
  /** The point between the fingers, in CSS pixels of the page at 100 %. */
  readonly unit: Point;
  /** The same point in CSS pixels of the page as drawn: the origin of the stretch. */
  readonly origin: Point;
  readonly zoom: number;
}

type Drag =
  | { readonly kind: 'move'; readonly id: string; readonly from: Point; readonly to: Point }
  | { readonly kind: 'rect' | 'line'; readonly from: Point; readonly to: Point }
  | { readonly kind: 'ink'; readonly points: Point[] };

const imageUrls = new WeakMap<Uint8Array, string>();

function imageUrl(bytes: Uint8Array, format: 'png' | 'jpeg'): string {
  let url = imageUrls.get(bytes);
  if (url === undefined) {
    url = URL.createObjectURL(new Blob([bytes.slice()], { type: `image/${format}` }));
    imageUrls.set(bytes, url);
  }
  return url;
}

interface SvgTextProps {
  readonly text: string;
  /** The point the text holds on to: its start, or its centre or end with `anchor`. */
  readonly origin: Point;
  readonly angle: number;
  readonly style: TextStyle;
  readonly fonts: readonly FontSummary[];
  readonly anchor?: 'start' | 'middle' | 'end';
}

/** A text in PDF units: the group flips it back upright under the page transform. */
function SvgText({
  text,
  origin,
  angle,
  style,
  fonts,
  anchor = 'start',
}: SvgTextProps): React.JSX.Element {
  const font = screenFont(style.font, fonts);
  return (
    <g
      transform={`translate(${String(origin.x)} ${String(origin.y)}) rotate(${String((angle * 180) / Math.PI)}) scale(1 -1)`}
    >
      <text
        fontSize={style.size}
        fontFamily={font.family}
        fontWeight={font.bold ? 700 : 400}
        fontStyle={font.italic ? 'italic' : 'normal'}
        fill={hexColour(style.colour)}
        textAnchor={anchor}
        xmlSpace="preserve"
      >
        {text.split('\n').map((line, index) => (
          // Lines have no identity of their own: their place is their key.
          <tspan key={`${String(index)}-${line}`} x={0} y={index * style.size * LINE_HEIGHT}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function AnnotationShape({ edit }: { readonly edit: AnnotationEdit }): React.JSX.Element {
  const colour = hexColour(edit.colour);
  const { rect } = edit;
  const quads = edit.quads ?? [rect];
  const common = { stroke: colour, strokeWidth: edit.width, fill: 'none', opacity: edit.opacity };
  switch (edit.type) {
    case 'highlight':
      return (
        <g className="ed-ann-highlight" opacity={edit.opacity}>
          {quads.map((quad) => (
            <rect
              key={`${String(quad.x0)}-${String(quad.y0)}`}
              x={quad.x0}
              y={quad.y0}
              width={quad.x1 - quad.x0}
              height={quad.y1 - quad.y0}
              fill={colour}
            />
          ))}
        </g>
      );
    case 'underline':
    case 'strike':
      return (
        <g opacity={edit.opacity}>
          {quads.map((quad) => {
            const y = edit.type === 'underline' ? quad.y0 + 0.5 : (quad.y0 + quad.y1) / 2;
            return (
              <line
                key={`${String(quad.x0)}-${String(quad.y0)}`}
                x1={quad.x0}
                x2={quad.x1}
                y1={y}
                y2={y}
                stroke={colour}
                strokeWidth={Math.max(1, (quad.y1 - quad.y0) / 14)}
              />
            );
          })}
        </g>
      );
    case 'ink':
      return (
        <g {...common} strokeLinecap="round" strokeLinejoin="round">
          {(edit.paths ?? []).map((path) => (
            <polyline
              key={path.map((point) => `${String(point.x)},${String(point.y)}`).join(' ')}
              points={path.map((point) => `${String(point.x)},${String(point.y)}`).join(' ')}
            />
          ))}
        </g>
      );
    case 'square':
      return (
        <rect
          {...common}
          x={rect.x0}
          y={rect.y0}
          width={rect.x1 - rect.x0}
          height={rect.y1 - rect.y0}
        />
      );
    case 'circle':
      return (
        <ellipse
          {...common}
          cx={(rect.x0 + rect.x1) / 2}
          cy={(rect.y0 + rect.y1) / 2}
          rx={(rect.x1 - rect.x0) / 2}
          ry={(rect.y1 - rect.y0) / 2}
        />
      );
    case 'line':
    case 'arrow': {
      const [from, to] = edit.paths?.[0] ?? [
        { x: rect.x0, y: rect.y0 },
        { x: rect.x1, y: rect.y1 },
      ];
      const start = from ?? { x: rect.x0, y: rect.y0 };
      const end = to ?? { x: rect.x1, y: rect.y1 };
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const head = Math.max(6, edit.width * 3);
      const wing = (side: number): string =>
        `${String(end.x - head * Math.cos(angle + side * 0.5))},${String(end.y - head * Math.sin(angle + side * 0.5))}`;
      return (
        <g {...common} strokeLinecap="round">
          <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} />
          {edit.type === 'arrow' && (
            <polyline points={`${wing(1)} ${String(end.x)},${String(end.y)} ${wing(-1)}`} />
          )}
        </g>
      );
    }
    case 'note':
      return (
        <g>
          <rect
            x={rect.x0}
            y={rect.y0}
            width={rect.x1 - rect.x0}
            height={rect.y1 - rect.y0}
            rx={3}
            fill={colour}
            stroke="#1c1a14"
            strokeWidth={0.8}
          />
          <path
            d={`M${String(rect.x0 + 4)} ${String(rect.y1 - 6)}h${String(rect.x1 - rect.x0 - 8)}M${String(rect.x0 + 4)} ${String(rect.y1 - 10)}h${String((rect.x1 - rect.x0 - 8) * 0.7)}`}
            stroke="#1c1a14"
            strokeWidth={1}
          />
        </g>
      );
  }
}

function EditShape({
  edit,
  words,
  fonts,
}: {
  readonly edit: Edit;
  readonly words: readonly EditorWord[];
  readonly fonts: readonly FontSummary[];
}): React.JSX.Element {
  switch (edit.kind) {
    case 'replace': {
      const covered = words.filter((word) =>
        word.glyphIds.some((id) => edit.glyphIds.includes(id)),
      );
      return (
        <g>
          {covered.map((word) => (
            <rect
              key={word.id}
              x={word.box.x0}
              y={word.box.y0}
              width={word.box.x1 - word.box.x0}
              height={word.box.y1 - word.box.y0}
              fill="#ffffff"
            />
          ))}
          {/* A centred or right-aligned line is drawn from its centre or its end (D-062). */}
          <SvgText
            text={edit.text}
            origin={anchorPoint(edit.origin, edit.angle, edit.anchor)}
            angle={edit.angle}
            style={edit.style}
            fonts={fonts}
            anchor={SVG_ANCHORS[edit.anchor?.align ?? 'left']}
          />
        </g>
      );
    }
    case 'whiteout':
      return (
        <g>
          <rect
            x={edit.rect.x0}
            y={edit.rect.y0}
            width={edit.rect.x1 - edit.rect.x0}
            height={edit.rect.y1 - edit.rect.y0}
            fill={hexColour(edit.colour)}
          />
          {edit.text !== undefined && (
            <SvgText
              text={edit.text.value}
              origin={{ x: edit.rect.x0 + 2, y: edit.rect.y1 - edit.text.style.size }}
              angle={0}
              style={edit.text.style}
              fonts={fonts}
            />
          )}
        </g>
      );
    case 'text':
      return (
        <SvgText text={edit.text} origin={edit.origin} angle={0} style={edit.style} fonts={fonts} />
      );
    case 'image': {
      const width = edit.rect.x1 - edit.rect.x0;
      const height = edit.rect.y1 - edit.rect.y0;
      const turned = edit.rotation === 90 || edit.rotation === 270;
      const [w, h] = turned ? [height, width] : [width, height];
      return (
        <g
          transform={`translate(${String(edit.rect.x0 + width / 2)} ${String(edit.rect.y0 + height / 2)}) rotate(${String(-edit.rotation)}) scale(1 -1)`}
          opacity={edit.opacity}
        >
          <image
            href={imageUrl(edit.bytes, edit.format)}
            x={-w / 2}
            y={-h / 2}
            width={w}
            height={h}
            preserveAspectRatio="none"
          />
        </g>
      );
    }
    case 'annotation':
      return <AnnotationShape edit={edit} />;
  }
}

/**
 * One page of the document: the drawing of pdf.js in a canvas, and above it an SVG in PDF
 * units with the edits, the frames and what the pointer draws. Presses become points of
 * the page; the editor decides what they do.
 */
export function PageStage(props: PageStageProps): React.JSX.Element {
  const {
    view,
    page,
    scale,
    frame,
    edits,
    words,
    fonts,
    fields,
    gesture,
    selectedId,
    marked,
    hoverable,
  } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [transform, setTransform] = useState<ViewTransform | undefined>(undefined);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<EditorWord | undefined>(undefined);
  const [pointer, setPointer] = useState<Point | undefined>(undefined);
  const hintId = useId();
  const pageElement = useRef<HTMLDivElement>(null);
  // Fingers on the page (D-062 § 4), kept out of the state: they change at every move.
  const fingers = useRef(new Map<number, Point>());
  const pan = useRef<PanState | null>(null);
  const pinchStart = useRef<PinchStart | null>(null);
  const focus = useRef<{ unit: Point; client: Point } | null>(null);
  const [pinch, setPinch] = useState<{ factor: number; origin: Point } | undefined>(undefined);
  const onCanvas = useRef(props.onCanvas);
  useLayoutEffect(() => {
    onCanvas.current = props.onCanvas;
  });

  useEffect(() => {
    let current = true;
    const element = canvas.current;
    if (element === null) {
      return undefined;
    }
    view.render(page, element, scale).then(
      (drawn) => {
        if (current) {
          setTransform(drawn);
          onCanvas.current(element, drawn);
        }
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [view, page, scale]);

  // After a pinch, the point under the fingers stays under them at the new zoom.
  useLayoutEffect(() => {
    const kept = focus.current;
    const element = pageElement.current;
    focus.current = null;
    const scroller = element?.parentElement;
    if (kept === null || element === null || scroller === null || scroller === undefined) {
      return;
    }
    const box = element.getBoundingClientRect();
    const shift = scrollToKeep(kept.unit, kept.client, { x: box.left, y: box.top }, scale);
    scroller.scrollLeft += shift.x;
    scroller.scrollTop += shift.y;
  }, [scale]);

  const width = frame.width * scale;
  const height = frame.height * scale;

  function pointOf(event: React.PointerEvent | React.MouseEvent): Point | undefined {
    const box = svg.current?.getBoundingClientRect();
    if (box === undefined || transform === undefined) {
      return undefined;
    }
    return toPdf(transform, { x: event.clientX - box.left, y: event.clientY - box.top });
  }

  /** A second finger starts a pinch: what the first one began is dropped. */
  function startPinch(): void {
    const spread = spreadOf([...fingers.current.values()]);
    const box = pageElement.current?.getBoundingClientRect();
    if (spread === undefined || box === undefined) {
      return;
    }
    setDrag(null);
    pan.current = null;
    pinchStart.current = {
      distance: spread.distance,
      client: spread.centre,
      unit: { x: (spread.centre.x - box.left) / scale, y: (spread.centre.y - box.top) / scale },
      origin: { x: spread.centre.x - box.left, y: spread.centre.y - box.top },
      zoom: scale,
    };
    setPinch({
      factor: 1,
      origin: { x: spread.centre.x - box.left, y: spread.centre.y - box.top },
    });
  }

  /** A touch on the page: two fingers zoom; one finger pans, or taps, or draws. */
  function touchDown(event: React.PointerEvent<SVGSVGElement>, point: Point): boolean {
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.current.size === 2) {
      startPinch();
      return true;
    }
    if (fingers.current.size > 1 || pinchStart.current !== null) {
      return true;
    }
    const draws = gesture === 'rect' || gesture === 'line' || gesture === 'ink';
    if (draws || (gesture === 'select' && onSelected(point))) {
      return false;
    }
    // Pan or tap: which one is known when the finger moves or lifts.
    pan.current = {
      id: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      last: { x: event.clientX, y: event.clientY },
      point,
      moved: false,
    };
    return true;
  }

  /** Whether a point is on the chosen object, which a press then drags. */
  function onSelected(point: Point): boolean {
    const selected = edits.find((edit) => edit.id === selectedId);
    if (selected === undefined || selected.kind === 'replace') {
      return false;
    }
    const bounds = boundsOf(selected, words);
    return (
      point.x >= bounds.x0 && point.x <= bounds.x1 && point.y >= bounds.y0 && point.y <= bounds.y1
    );
  }

  function handleDown(event: React.PointerEvent<SVGSVGElement>): void {
    const point = pointOf(event);
    if (point === undefined || event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType === 'touch' && touchDown(event, point)) {
      return;
    }
    if (gesture === 'rect' || gesture === 'line') {
      setDrag({ kind: gesture, from: point, to: point });
    } else if (gesture === 'ink') {
      setDrag({ kind: 'ink', points: [point] });
    } else if (gesture === 'select' && selectedId !== undefined && onSelected(point)) {
      setDrag({ kind: 'move', id: selectedId, from: point, to: point });
    } else {
      props.onPress(point, event);
    }
  }

  /** A finger moves: the pinch follows, or the page scrolls under a panning finger. */
  function touchMove(event: React.PointerEvent<SVGSVGElement>): boolean {
    if (!fingers.current.has(event.pointerId)) {
      return false;
    }
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const started = pinchStart.current;
    if (started !== null) {
      const spread = spreadOf([...fingers.current.values()]);
      if (spread !== undefined) {
        const zoom = pinchZoom(started.zoom, started.distance, spread.distance);
        setPinch({ factor: zoom / started.zoom, origin: started.origin });
      }
      return true;
    }
    const current = pan.current;
    if (current === null || current.id !== event.pointerId) {
      return false;
    }
    const now = { x: event.clientX, y: event.clientY };
    current.moved = current.moved || travelled(current.start, now);
    if (current.moved) {
      pageElement.current?.parentElement?.scrollBy(current.last.x - now.x, current.last.y - now.y);
      current.last = now;
    }
    return true;
  }

  /** A finger lifts: the pinch sets its zoom, a finger that did not move taps. */
  function touchUp(event: React.PointerEvent<SVGSVGElement>, cancelled: boolean): boolean {
    if (!fingers.current.delete(event.pointerId)) {
      return false;
    }
    const started = pinchStart.current;
    if (started !== null) {
      if (fingers.current.size < 2 && pinch !== undefined) {
        const zoom = pinchZoom(started.zoom, 1, pinch.factor);
        focus.current = { unit: started.unit, client: started.client };
        setPinch(undefined);
        if (zoom !== started.zoom) {
          props.onZoom(zoom);
        }
      }
      if (fingers.current.size === 0) {
        pinchStart.current = null;
      }
      return true;
    }
    const current = pan.current;
    if (current === null || current.id !== event.pointerId) {
      return false;
    }
    pan.current = null;
    if (!current.moved && !cancelled) {
      props.onPress(current.point, event);
    }
    return true;
  }

  function handleMove(event: React.PointerEvent<SVGSVGElement>): void {
    if (event.pointerType === 'touch' && touchMove(event)) {
      return;
    }
    const point = pointOf(event);
    if (point === undefined) {
      return;
    }
    if (drag === null) {
      if (props.ghost !== undefined) {
        setPointer(point);
      }
      if (hoverable) {
        setHover(
          words.find(
            (word) =>
              point.x >= word.box.x0 &&
              point.x <= word.box.x1 &&
              point.y >= word.box.y0 &&
              point.y <= word.box.y1,
          ),
        );
      }
      return;
    }
    if (drag.kind === 'ink') {
      drag.points.push(point);
      setDrag({ kind: 'ink', points: drag.points });
    } else {
      setDrag({ ...drag, to: point });
    }
  }

  function handleUp(event: React.PointerEvent<SVGSVGElement>): void {
    if (event.pointerType === 'touch' && touchUp(event, false)) {
      return;
    }
    const current = drag;
    setDrag(null);
    if (current === null) {
      return;
    }
    if (current.kind === 'move') {
      const dx = current.to.x - current.from.x;
      const dy = current.to.y - current.from.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) {
        props.onMove(current.id, dx, dy);
      } else {
        props.onPress(current.from, event);
      }
    } else if (current.kind === 'ink') {
      props.onInk(current.points);
    } else {
      props.onRect(current.from, current.to);
    }
  }

  const preview = ((): ReactNode => {
    if (drag === null) {
      return null;
    }
    if (drag.kind === 'ink') {
      return (
        <polyline
          className="ed-preview"
          points={drag.points.map((point) => `${String(point.x)},${String(point.y)}`).join(' ')}
          stroke={props.strokeColour}
          fill="none"
          strokeWidth={2}
        />
      );
    }
    if (drag.kind === 'line') {
      return (
        <line
          className="ed-preview"
          x1={drag.from.x}
          y1={drag.from.y}
          x2={drag.to.x}
          y2={drag.to.y}
          stroke={props.strokeColour}
          strokeWidth={2}
        />
      );
    }
    if (drag.kind === 'rect') {
      const rect = dragRect(drag.from, drag.to, 0);
      return (
        <rect
          className="ed-drag-box"
          x={rect.x0}
          y={rect.y0}
          width={rect.x1 - rect.x0}
          height={rect.y1 - rect.y0}
        />
      );
    }
    return null;
  })();

  const moving = drag?.kind === 'move' ? drag : undefined;
  const frames: Rect[] = [
    ...marked.map((word) => word.box),
    ...(hover !== undefined && hoverable ? [hover.box] : []),
  ];
  const selected = edits.find((edit) => edit.id === selectedId);
  const ghost = props.ghost;

  return (
    // The page takes the focus for the keys of the tools (spec § 5: all from the keyboard);
    // its role, application, says its keys are its own.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={pageElement}
      id={PAGE_ID}
      className="ed-page"
      style={{
        width,
        height,
        // While two fingers pinch, the drawn page is only stretched; it is drawn again after.
        ...(pinch === undefined
          ? {}
          : {
              transform: `scale(${String(pinch.factor)})`,
              transformOrigin: `${String(pinch.origin.x)}px ${String(pinch.origin.y)}px`,
            }),
      }}
      role="application"
      aria-label={props.label}
      aria-describedby={hintId}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      onKeyDown={props.onKeyDown}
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
        ref={svg}
        className={`ed-page-layer is-${gesture}`}
        width={width}
        height={height}
        role="img"
        aria-label={props.label}
        onPointerDown={handleDown}
        // The page takes no focus: a field it opens (a word to replace, a new text) keeps it.
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={(event) => {
          if (!touchUp(event, true)) {
            setDrag(null);
          }
        }}
        onPointerLeave={() => {
          setHover(undefined);
          setPointer(undefined);
        }}
        onDoubleClick={(event) => {
          const point = pointOf(event);
          if (point !== undefined) {
            props.onDoublePress(point);
          }
        }}
      >
        {transform !== undefined && (
          <g transform={svgMatrix(transform)}>
            {fields.flatMap((field) =>
              field.widgets
                .filter((widget) => widget.page === page)
                .map((widget) => (
                  <rect
                    key={`${field.name}-${String(widget.rect.x0)}-${String(widget.rect.y0)}`}
                    className="ed-field-box"
                    x={widget.rect.x0}
                    y={widget.rect.y0}
                    width={widget.rect.x1 - widget.rect.x0}
                    height={widget.rect.y1 - widget.rect.y0}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      props.onFieldClick(field.name);
                    }}
                  />
                )),
            )}
            {edits.map((edit) => (
              <g
                key={edit.id}
                transform={
                  moving?.id === edit.id
                    ? `translate(${String(moving.to.x - moving.from.x)} ${String(moving.to.y - moving.from.y)})`
                    : undefined
                }
              >
                <EditShape edit={edit} words={words} fonts={fonts} />
              </g>
            ))}
            {frames.map((box) => (
              <rect
                key={`${String(box.x0)}-${String(box.y0)}`}
                className="ed-word-frame"
                x={box.x0}
                y={box.y0}
                width={box.x1 - box.x0}
                height={box.y1 - box.y0}
              />
            ))}
            {selected !== undefined &&
              (() => {
                const box = boundsOf(selected, words);
                const shift =
                  moving?.id === selected.id
                    ? { x: moving.to.x - moving.from.x, y: moving.to.y - moving.from.y }
                    : { x: 0, y: 0 };
                const sel = rectBetween(
                  { x: box.x0 + shift.x - 2, y: box.y0 + shift.y - 2 },
                  { x: box.x1 + shift.x + 2, y: box.y1 + shift.y + 2 },
                );
                return (
                  <rect
                    className="ed-select-box"
                    x={sel.x0}
                    y={sel.y0}
                    width={sel.x1 - sel.x0}
                    height={sel.y1 - sel.y0}
                  />
                );
              })()}
            {preview}
            {ghost !== undefined && pointer !== undefined && (
              <g
                className="ed-ghost"
                transform={`translate(${String(pointer.x)} ${String(pointer.y)}) scale(1 -1)`}
              >
                <image
                  href={imageUrl(ghost.bytes, ghost.format)}
                  x={-ghost.width / 2}
                  y={-ghost.height / 2}
                  width={ghost.width}
                  height={ghost.height}
                  preserveAspectRatio="none"
                />
                <rect
                  x={-ghost.width / 2}
                  y={-ghost.height / 2}
                  width={ghost.width}
                  height={ghost.height}
                />
              </g>
            )}
          </g>
        )}
      </svg>
      {transform !== undefined && props.children?.(transform)}
    </div>
  );
}
