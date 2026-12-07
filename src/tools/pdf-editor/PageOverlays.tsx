import { useId, useLayoutEffect, useRef } from 'react';

import { union } from '../../engines/pdf/content/Geometry';
import type { Edit, FieldValue, TextStyle } from '../../engines/pdf/edit/EditPlan';
import type {
  EditorWord,
  FieldSummary,
  FontSummary,
} from '../../engines/pdf/edit/PdfEditorDocument';
import { boundsOf, isResizable, resizeEdit, screenFont } from './editTools';
import { objectLabel } from './editorText';
import type { ReplaceDraft, TextDraft } from './editorTypes';
import { screenBox, toPdf, toScreen, type ViewTransform } from './geometry';
import type { EditorMessages } from './messages';

/** The HTML laid over a page: fields to type in, the values of the form, the objects. */

interface ReplaceInlineProps {
  readonly t: EditorMessages;
  readonly transform: ViewTransform;
  readonly zoom: number;
  readonly replace: ReplaceDraft;
  readonly chosen: readonly EditorWord[];
  readonly fonts: readonly FontSummary[];
  /** Characters the document font lacks: underlined in dots (mock-up screen 3 bis). */
  readonly missing: readonly string[];
  readonly onText: (text: string) => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** The characters of the mirror line up with those of the field. */
const MIRROR_JUSTIFY = { left: 'flex-start', centre: 'center', right: 'flex-end' } as const;

/**
 * The field that takes the place of the words being replaced, at their size (spec § 2). It
 * opens with the word clicked selected (D-062), and grows from the start, the centre or the
 * right edge of the old text, as the saved text will. A new draft needs a new field (`key`).
 */
export function ReplaceInline(props: ReplaceInlineProps): React.JSX.Element | null {
  const { replace, chosen, transform, zoom } = props;
  const field = useRef<HTMLInputElement>(null);
  const { start, end } = replace.selection;
  useLayoutEffect(() => {
    field.current?.setSelectionRange(start, end);
  }, [start, end]);
  if (chosen.length === 0) {
    return null;
  }
  const box = screenBox(transform, chosen.map((word) => word.box).reduce(union));
  const font = screenFont(replace.style.font, props.fonts);
  const missing = new Set(props.missing);
  const fontSize = replace.style.size * zoom;
  const textStyle = {
    fontSize,
    fontFamily: font.family,
    fontWeight: font.bold ? 700 : 400,
    fontStyle: font.italic ? 'italic' : 'normal',
  } as const;
  const width = Math.max(box.width + 8, Math.max(replace.text.length, 4) * 0.62 * fontSize);
  const align = replace.anchor?.align ?? 'left';
  const left =
    align === 'centre'
      ? box.left + box.width / 2 - width / 2
      : align === 'right'
        ? box.left + box.width + 4 - width
        : box.left - 4;
  const textAlign = align === 'centre' ? 'center' : align;
  return (
    <span
      className="ed-inline-wrap"
      style={{ left, top: box.top - 3, width, height: box.height + 6, fontSize }}
    >
      <input
        ref={field}
        className="ed-inline"
        aria-label={props.t.newText}
        style={{ ...textStyle, textAlign }}
        value={replace.text}
        // A click on a word opens this field to type at once (spec § 2).
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        onChange={(event) => {
          props.onText(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            props.onConfirm();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            props.onCancel();
          }
        }}
      />
      {missing.size > 0 && (
        <span
          className="ed-inline-mirror"
          style={{ ...textStyle, justifyContent: MIRROR_JUSTIFY[align] }}
          aria-hidden="true"
        >
          {Array.from(replace.text).map((char, index) =>
            // The characters have no identity of their own: their place is their key.
            missing.has(char) ? (
              <span key={`${String(index)}-${char}`} className="ed-fallback">
                {char}
              </span>
            ) : (
              char
            ),
          )}
        </span>
      )}
    </span>
  );
}

interface TextDraftInlineProps {
  readonly t: EditorMessages;
  readonly transform: ViewTransform;
  readonly zoom: number;
  readonly draft: TextDraft;
  readonly style: TextStyle;
  readonly fonts: readonly FontSummary[];
  readonly onText: (text: string) => void;
  readonly onCommit: () => void;
  readonly onCancel: () => void;
}

/** A new text typed right on the page (A5); Ctrl Enter or leaving the field keeps it. */
export function TextDraftInline(props: TextDraftInlineProps): React.JSX.Element {
  const { draft, style, transform, zoom } = props;
  const at = toScreen(transform, { x: draft.origin.x, y: draft.origin.y + style.size * 0.8 });
  const font = screenFont(style.font, props.fonts);
  return (
    <textarea
      className="ed-inline ed-inline-text"
      aria-label={props.t.text}
      style={{
        left: at.x - 3,
        top: at.y - 2,
        fontSize: style.size * zoom,
        fontFamily: font.family,
        fontWeight: font.bold ? 700 : 400,
        fontStyle: font.italic ? 'italic' : 'normal',
      }}
      value={draft.text}
      maxLength={2000}
      // The click on the page asks for a text right there (A5).
      // eslint-disable-next-line jsx-a11y/no-autofocus
      autoFocus
      onChange={(event) => {
        props.onText(event.target.value);
      }}
      onBlur={props.onCommit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          props.onCancel();
        } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          props.onCommit();
        }
      }}
    />
  );
}

interface FieldValuesProps {
  readonly transform: ViewTransform;
  readonly zoom: number;
  readonly page: number;
  readonly fields: readonly FieldSummary[];
  readonly values: Readonly<Record<string, FieldValue>>;
}

/** What the user typed in the form, shown in its boxes (approximate preview). */
export function FieldValues({
  transform,
  zoom,
  page,
  fields,
  values,
}: FieldValuesProps): React.JSX.Element {
  return (
    <>
      {fields.flatMap((field) => {
        const value = values[field.name];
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
  );
}

interface ObjectLayerProps {
  readonly t: EditorMessages;
  readonly transform: ViewTransform;
  readonly edits: readonly Edit[];
  readonly words: readonly EditorWord[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string) => void;
  readonly onMove: (id: string, dx: number, dy: number, merge: boolean) => void;
  /** A changed copy of an object (resized); `merge` folds it into the last step of Ctrl Z. */
  readonly onChange: (edit: Edit, merge: boolean) => void;
  readonly onRemove: (id: string) => void;
  readonly onDuplicate: (id: string) => void;
  /** Enter on an object: its settings, in the panel. */
  readonly onOpen: (id: string) => void;
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/**
 * The objects placed on the page, each a button laid over its drawing (spec § 5): Tab
 * reaches them, the arrows move them, Delete removes them, Ctrl D copies them. The pointer
 * goes through them to the page, which handles the drags.
 */
export function ObjectLayer(props: ObjectLayerProps): React.JSX.Element {
  const { t, transform, edits, words, selectedId } = props;
  const hintId = useId();
  const resizing = useRef<{ edit: Edit; x: number; y: number; moved: boolean } | null>(null);

  function pdfDelta(dx: number, dy: number): { dx: number; dy: number } {
    const origin = toPdf(transform, { x: 0, y: 0 });
    const moved = toPdf(transform, { x: dx, y: dy });
    return { dx: moved.x - origin.x, dy: moved.y - origin.y };
  }

  return (
    <>
      <span id={hintId} className="visually-hidden">
        {t.moveHint}
      </span>
      {edits.map((edit) => {
        const box = screenBox(transform, boundsOf(edit, words));
        const selected = edit.id === selectedId;
        return (
          <span
            key={edit.id}
            className={`ed-obj${selected ? ' is-selected' : ''}`}
            style={{
              left: box.left - 2,
              top: box.top - 2,
              width: box.width + 4,
              height: box.height + 4,
            }}
          >
            <button
              type="button"
              className="ed-obj-focus"
              data-edit={edit.id}
              aria-label={objectLabel(t, edit)}
              aria-describedby={hintId}
              aria-current={selected}
              onFocus={() => {
                props.onSelect(edit.id);
              }}
              onKeyDown={(event) => {
                const arrow = ARROWS[event.key];
                const control = event.ctrlKey || event.metaKey;
                if (arrow !== undefined && !control && !event.altKey) {
                  event.preventDefault();
                  if (edit.kind !== 'replace') {
                    const step = event.shiftKey ? 10 : 1;
                    props.onMove(edit.id, arrow[0] * step, arrow[1] * step, event.repeat);
                  }
                } else if (event.key === 'Delete' || event.key === 'Backspace') {
                  event.preventDefault();
                  event.currentTarget.closest<HTMLElement>('.ed-page')?.focus();
                  props.onRemove(edit.id);
                } else if (control && event.key.toLowerCase() === 'd') {
                  event.preventDefault();
                  if (edit.kind !== 'replace') {
                    props.onDuplicate(edit.id);
                  }
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  props.onOpen(edit.id);
                }
              }}
            />
            {selected && isResizable(edit) && (
              <button
                type="button"
                className="ed-handle"
                aria-label={t.resize}
                onKeyDown={(event) => {
                  const arrow = ARROWS[event.key];
                  if (arrow === undefined) {
                    return;
                  }
                  event.preventDefault();
                  // Right and down grow the object, left and up shrink it.
                  const step = (event.shiftKey ? 10 : 1) * (arrow[0] + -arrow[1]);
                  props.onChange(resizeEdit(edit, step, 0), event.repeat);
                }}
                onPointerDown={(event) => {
                  if (event.button !== 0) {
                    return;
                  }
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  resizing.current = { edit, x: event.clientX, y: event.clientY, moved: false };
                }}
                onPointerMove={(event) => {
                  const start = resizing.current;
                  if (start === null) {
                    return;
                  }
                  const delta = pdfDelta(event.clientX - start.x, event.clientY - start.y);
                  props.onChange(resizeEdit(start.edit, delta.dx, delta.dy), start.moved);
                  start.moved = true;
                }}
                onPointerUp={() => {
                  resizing.current = null;
                }}
              />
            )}
          </span>
        );
      })}
    </>
  );
}
