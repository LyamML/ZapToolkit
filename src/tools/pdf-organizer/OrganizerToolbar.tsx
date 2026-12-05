import { useId, useState } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';
import { Icon } from '../../ui/icons';

const messages = defineMessages({
  en: {
    undo: 'Undo (Ctrl+Z)',
    redo: 'Redo (Ctrl+Y)',
    smaller: 'Smaller thumbnails',
    larger: 'Larger thumbnails',
    newName: 'Name of the new PDF',
  },
  fr: {
    undo: 'Annuler (Ctrl+Z)',
    redo: 'Rétablir (Ctrl+Y)',
    smaller: 'Vignettes plus petites',
    larger: 'Vignettes plus grandes',
    newName: 'Nom du nouveau PDF',
  },
});

/** Thumbnail sizes: 0 (small), 1 (middle, at first) and 2 (large). */
export type Zoom = 0 | 1 | 2;

interface OrganizerToolbarProps {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly zoom: Zoom;
  readonly onZoom: (zoom: Zoom) => void;
  readonly name: NameFieldProps;
  readonly saveLabel: string;
  readonly saveDisabled: boolean;
  readonly onSave: () => void;
}

/** The bar above the pages (D-045): history, thumbnail size, name of the file and saving. */
export function OrganizerToolbar(props: OrganizerToolbarProps): React.JSX.Element {
  const t = useMessages(messages);
  const { zoom, onZoom } = props;
  return (
    <div className="org-toolbar">
      <button
        type="button"
        className="icon-button"
        aria-label={t.undo}
        disabled={!props.canUndo}
        onClick={props.onUndo}
      >
        <Icon name="undo" size={20} />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t.redo}
        disabled={!props.canRedo}
        onClick={props.onRedo}
      >
        <Icon name="redo" size={20} />
      </button>
      <span className="org-sep" aria-hidden="true" />
      <button
        type="button"
        className="icon-button"
        aria-label={t.smaller}
        disabled={zoom === 0}
        onClick={() => {
          onZoom(zoom === 2 ? 1 : 0);
        }}
      >
        <Icon name="zoom-out" size={20} />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t.larger}
        disabled={zoom === 2}
        onClick={() => {
          onZoom(zoom === 0 ? 1 : 2);
        }}
      >
        <Icon name="zoom-in" size={20} />
      </button>
      <span className="org-spacer" />
      <span className="org-toolbar-save">
        <NameField {...props.name} />
        <SaveButton label={props.saveLabel} disabled={props.saveDisabled} onSave={props.onSave} />
      </span>
    </div>
  );
}

export function SaveButton({
  label,
  disabled,
  onSave,
}: {
  readonly label: string;
  readonly disabled: boolean;
  readonly onSave: () => void;
}): React.JSX.Element {
  return (
    <button type="button" className="btn btn-accent" disabled={disabled} onClick={onSave}>
      <Icon name="download" size={18} />
      {label}
    </button>
  );
}

export interface NameFieldProps {
  /** The name the file will be saved under, without its extension. */
  readonly value: string;
  readonly extension: '.pdf' | '.zip';
  readonly onRename: (name: string) => void;
}

/**
 * The name of the new file. Enter or leaving the field keeps the name typed, Escape the
 * one before; an empty field goes back to the automatic name (A9).
 */
export function NameField({ value, extension, onRename }: NameFieldProps): React.JSX.Element {
  const t = useMessages(messages);
  const fieldId = useId();
  const [draft, setDraft] = useState<string | undefined>(undefined);

  function finish(save: boolean): void {
    if (save && draft !== undefined && draft !== value) {
      onRename(draft);
    }
    setDraft(undefined);
  }

  return (
    <span className="org-name">
      <label htmlFor={fieldId} className="visually-hidden">
        {t.newName}
      </label>
      <input
        id={fieldId}
        type="text"
        spellCheck={false}
        value={draft ?? value}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            finish(true);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            finish(false);
          }
        }}
        onBlur={() => {
          finish(true);
        }}
      />
      <span aria-hidden="true">{extension}</span>
    </span>
  );
}
