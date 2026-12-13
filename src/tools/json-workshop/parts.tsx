import { useId, type DragEvent, type ReactNode } from 'react';

import { Icon } from '../../ui/icons';
import { useFileDrop } from '../../ui/useFileDrop';

/** A choice among a few options, as a group of radio buttons (mockup, `.seg`). */
export function Segmented<T extends string | number>({
  legend,
  label,
  options,
  value,
  onChange,
  stacked = false,
  disabled = false,
}: {
  readonly legend?: string;
  /** The name of the group when it has no legend (the section title, most often). */
  readonly label?: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly stacked?: boolean;
  readonly disabled?: boolean;
}): React.JSX.Element {
  const name = useId();
  const group = (
    <div
      className={`json-seg${stacked ? ' is-stack' : ''}`}
      role={legend === undefined ? 'radiogroup' : undefined}
      aria-label={legend === undefined ? label : undefined}
    >
      {options.map((option) => (
        <label key={String(option.value)}>
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            disabled={disabled}
            onChange={() => {
              onChange(option.value);
            }}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
  if (legend === undefined) {
    return group;
  }
  return (
    <fieldset className="json-field">
      <legend>{legend}</legend>
      {group}
    </fieldset>
  );
}

export function Check({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly disabled?: boolean;
}): React.JSX.Element {
  return (
    <label className="json-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

/** A section of the settings panel, titled like the mockup's. */
export function SideSection({
  title,
  children,
  titleClass = 'json-side-label',
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly titleClass?: string;
}): React.JSX.Element {
  const id = useId();
  return (
    <section className="json-side-section" aria-labelledby={id}>
      <h2 className={titleClass} id={id}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * The state line under the work area. `announce: false` keeps it quiet for screen readers,
 * for a line that changes at each keystroke (encoder, spec § 4).
 */
export function StatusLine({
  text,
  bad = false,
  right,
  announce = true,
  quiet,
}: {
  readonly text: string;
  readonly bad?: boolean;
  readonly right?: string | undefined;
  readonly announce?: boolean;
  /**
   * Shown at the end of the line but never announced (the active cell of a grid). A page
   * that uses it passes it always, `''` when empty, so the announced part is never redrawn.
   */
  readonly quiet?: string | undefined;
}): React.JSX.Element {
  const role = announce ? 'status' : undefined;
  const said = (
    <>
      {text !== '' && <b className={bad ? 'is-bad' : undefined}>{text}</b>}
      {right !== undefined && <span className="json-status-right">{right}</span>}
    </>
  );
  if (quiet === undefined) {
    return (
      <div className="json-status" role={role}>
        {said}
      </div>
    );
  }
  return (
    <div className="json-status">
      <span className="json-status-said" role={role}>
        {said}
      </span>
      <span className="json-status-quiet">{quiet}</span>
    </div>
  );
}

/** One of the two panes of a split view: a title, maybe a button, then its content. */
export function Pane({
  title,
  note,
  action,
  onFiles,
  children,
}: {
  readonly title: string;
  readonly note?: string | undefined;
  readonly action?: ReactNode;
  /** Given: the pane takes the files dropped on it, the page's own drop does not see them. */
  readonly onFiles?: ((files: File[]) => void) | undefined;
  readonly children: ReactNode;
}): React.JSX.Element {
  const drop = useFileDrop(onFiles ?? ignore, onFiles === undefined);
  const handlers =
    onFiles === undefined
      ? {}
      : {
          onDragOver: (event: DragEvent<HTMLElement>) => {
            event.stopPropagation();
            drop.handlers.onDragOver(event);
          },
          onDragLeave: drop.handlers.onDragLeave,
          onDrop: (event: DragEvent<HTMLElement>) => {
            event.stopPropagation();
            drop.handlers.onDrop(event);
          },
        };
  return (
    <div className={`json-pane${drop.dragging ? ' is-dragging' : ''}`} {...handlers}>
      <div className="json-pane-head">
        <span>{title}</span>
        {note !== undefined && <small>{note}</small>}
        {action}
      </div>
      {children}
    </div>
  );
}

function ignore(): void {
  // A pane without its own drop zone.
}

/** A small icon button of a pane head: copy the result. */
export function PaneCopy({
  label,
  onClick,
  disabled = false,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly disabled?: boolean;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name="copy" size={18} />
    </button>
  );
}

/** A banner over an editor: a fault, a failure, a warning (mockup, `.err-banner`). */
export function Banner({
  id,
  title,
  children,
  actions,
  alert = true,
  icon = false,
}: {
  readonly id?: string;
  readonly title?: string | undefined;
  readonly children: ReactNode;
  readonly actions?: ReactNode;
  readonly alert?: boolean;
  /** An ⓘ before the text (encoder mock-up). */
  readonly icon?: boolean;
}): React.JSX.Element {
  return (
    <div
      className={`json-banner${alert ? '' : ' is-note'}`}
      role={alert ? 'alert' : 'status'}
      id={id}
    >
      {icon && <Icon name="info" size={18} />}
      {/* Two blocks: a screen reader reads the place, then the fault, not one run-on line. */}
      <div className="json-banner-text">
        {title !== undefined && (
          <p>
            <strong>{title}</strong>
          </p>
        )}
        <p>{children}</p>
      </div>
      {actions}
    </div>
  );
}
