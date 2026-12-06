import { useId } from 'react';

import type { AnnotationEdit, AnnotationType } from '../../../engines/pdf/edit/EditPlan';
import type { EditorWord } from '../../../engines/pdf/edit/PdfEditorDocument';
import { Icon, type IconName } from '../../../ui/icons';
import type { AnnotateSettings, AnnotateTool, ShapeType } from '../editorTypes';
import type { EditorMessages } from '../messages';
import { NumberField, PanelHead, Range, Swatches } from './controls';
import type { PanelProps } from './panelProps';

const MARK_COLOURS = [
  ['yellow', '#ffd500'],
  ['green', '#7ed3a0'],
  ['blue', '#8cc0ff'],
  ['coral', '#ff9f8a'],
  ['red', '#c0392b'],
] as const;

const ANNOTATE_ICONS: Readonly<Record<AnnotationType, IconName>> = {
  highlight: 'marker',
  underline: 'underline',
  strike: 'strike',
  ink: 'pen',
  square: 'square',
  circle: 'ellipse',
  line: 'line',
  arrow: 'arrow',
  note: 'comment',
};

/** The words a mark of text covers, read in order: "Highlight, “Subject”". */
function markedText(edit: AnnotationEdit, words: readonly EditorWord[]): string {
  const quads = edit.quads ?? [];
  const covered = words.filter((word) =>
    quads.some(
      (quad) =>
        word.box.x0 < quad.x1 &&
        word.box.x1 > quad.x0 &&
        word.box.y0 < quad.y1 &&
        word.box.y1 > quad.y0,
    ),
  );
  const text = covered.map((word) => word.text).join(' ');
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

function itemLabel(t: EditorMessages, edit: AnnotationEdit, words: readonly EditorWord[]): string {
  const label = t.annotationLabel[edit.type];
  const text = edit.quads === undefined ? '' : markedText(edit, words);
  return text === '' ? label : t.annotationOn(label, text);
}

/** "Annotate" (A12, mock-up screen 9): the kind of mark, its colour, and the list of the page. */
export function AnnotatePanel(props: PanelProps): React.JSX.Element {
  const { t, annotate, pageEdits, selected, words } = props;
  const id = useId();
  const set = (change: Partial<AnnotateSettings>): void => {
    props.onAnnotate({ ...annotate, ...change });
  };
  const note = selected?.kind === 'annotation' && selected.type === 'note' ? selected : undefined;
  const tools: [AnnotateTool, IconName, string][] = [
    ['highlight', 'marker', t.highlight],
    ['underline', 'underline', t.underline],
    ['strike', 'strike', t.strike],
    ['ink', 'pen', t.drawTool],
    ['shape', 'square', t.shape],
    ['note', 'comment', t.comment],
  ];
  const shapes: [ShapeType, IconName, string][] = [
    ['square', 'square', t.rectangle],
    ['circle', 'ellipse', t.ellipse],
    ['line', 'line', t.line],
    ['arrow', 'arrow', t.arrow],
  ];
  const annotations = pageEdits.filter(
    (edit): edit is AnnotationEdit => edit.kind === 'annotation',
  );
  return (
    <>
      <PanelHead t={t} title={t.annotatePanel} onClose={props.onClose} />
      <div className="ed-sec">
        <div className="pbtn-grid">
          {tools.map(([tool, icon, label]) => (
            <button
              key={tool}
              type="button"
              className="pbtn"
              aria-pressed={annotate.tool === tool}
              onClick={() => {
                set({ tool });
              }}
            >
              <Icon name={icon} size={18} />
              {label}
            </button>
          ))}
        </div>
        {annotate.tool === 'shape' && (
          <div className="fmt" role="group" aria-label={t.shape}>
            {shapes.map(([shape, icon, label]) => (
              <button
                key={shape}
                type="button"
                aria-label={label}
                aria-pressed={annotate.shape === shape}
                onClick={() => {
                  set({ shape });
                }}
              >
                <Icon name={icon} size={18} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="ed-sec">
        <h3>{t.colour}</h3>
        <Swatches
          label={t.colour}
          colours={MARK_COLOURS}
          names={t.colours}
          value={annotate.colour}
          onChange={(colour) => {
            set({ colour });
          }}
        />
        <Range
          label={t.opacity}
          value={annotate.opacity}
          onChange={(opacity) => {
            set({ opacity });
          }}
        />
        {(annotate.tool === 'ink' || annotate.tool === 'shape') && (
          <NumberField
            label={t.thickness}
            unit="pt"
            min={0.5}
            max={20}
            value={annotate.width}
            onChange={(width) => {
              set({ width });
            }}
          />
        )}
      </div>
      {note !== undefined && (
        <div className="ed-sec">
          <div className="fld">
            <label htmlFor={id}>{t.commentText}</label>
            <textarea
              id={id}
              className="inp"
              maxLength={5000}
              value={note.contents ?? ''}
              onChange={(event) => {
                props.onUpdate({ ...note, contents: event.target.value }, true);
              }}
            />
          </div>
        </div>
      )}
      <div className="ed-sec">
        <h3>{t.onThisPage}</h3>
        {annotations.length === 0 ? (
          <p className="ed-text ed-muted">{t.noAnnotations}</p>
        ) : (
          <ul className="ed-list">
            {annotations.map((edit) => {
              const label = itemLabel(t, edit, words);
              return (
                <li key={edit.id} className={edit.id === selected?.id ? 'is-selected' : undefined}>
                  <Icon name={ANNOTATE_ICONS[edit.type]} size={16} />
                  <span>{label}</span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t.removeItem(label)}
                    onClick={() => {
                      props.onRemove(edit.id);
                    }}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
