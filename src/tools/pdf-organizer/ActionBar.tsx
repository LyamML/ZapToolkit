import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';
import { Icon } from '../../ui/icons';

const messages = defineMessages({
  en: {
    undo: 'Undo',
    redo: 'Redo',
    split: 'Split into several files',
    rename: 'Rename',
    newName: 'Name of the new PDF',
    moreOptions: 'More options',
  },
  fr: {
    undo: 'Annuler',
    redo: 'Rétablir',
    split: 'Découper en plusieurs fichiers',
    rename: 'Renommer',
    newName: 'Nom du nouveau PDF',
    moreOptions: 'Plus d’options',
  },
});

interface ActionBarProps {
  /** "15 pages, about 2.1 MB". */
  readonly summary: string;
  readonly fileName: string;
  readonly onRename: (name: string) => void;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  /** Content of the "More options" panel. */
  readonly options: ReactNode;
  /** "Split into several files": opens or closes the split choices (D-039). */
  readonly splitting: boolean;
  readonly onToggleSplit: () => void;
  readonly primaryLabel: string;
  readonly primaryDisabled: boolean;
  /** Id of a form the main button submits (the split form), instead of `onPrimary`. */
  readonly primaryForm?: string | undefined;
  readonly onPrimary?: (() => void) | undefined;
}

/** The bar fixed at the bottom of the organiser: what will be saved, and the save button. */
export function ActionBar(props: ActionBarProps): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <div className="action-bar">
      <div className="action-bar-inner">
        <span className="action-bar-summary">
          <strong>{props.summary}</strong>
          <FileName name={props.fileName} onRename={props.onRename} />
        </span>
        <span className="action-bar-history">
          <button
            type="button"
            className="icon-button"
            aria-label={t.undo}
            disabled={!props.canUndo}
            onClick={props.onUndo}
          >
            <Icon name="undo" size={18} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t.redo}
            disabled={!props.canRedo}
            onClick={props.onRedo}
          >
            <Icon name="redo" size={18} />
          </button>
        </span>
        <MoreOptions>{props.options}</MoreOptions>
        <button
          type="button"
          className="outline-button outline-button-large"
          aria-pressed={props.splitting}
          onClick={props.onToggleSplit}
        >
          <Icon name="scissors" size={17} />
          {t.split}
        </button>
        <button
          type={props.primaryForm === undefined ? 'button' : 'submit'}
          form={props.primaryForm}
          className="save-button"
          disabled={props.primaryDisabled}
          onClick={props.onPrimary}
        >
          <svg className="save-button-bolt" viewBox="20 12 52 68" aria-hidden="true">
            <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
          </svg>
          {props.primaryLabel}
        </button>
      </div>
    </div>
  );
}

/** The name of the new PDF, and a "Rename" link that turns it into a field. */
function FileName({
  name,
  onRename,
}: {
  readonly name: string;
  readonly onRename: (name: string) => void;
}): React.JSX.Element {
  const t = useMessages(messages);
  const fieldId = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (!editing) {
    return (
      <span className="action-bar-name">
        {name}{' '}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setDraft(name.replace(/\.pdf$/i, ''));
            setEditing(true);
          }}
        >
          {t.rename}
        </button>
      </span>
    );
  }
  function finish(save: boolean): void {
    if (save) {
      onRename(draft);
    }
    setEditing(false);
  }
  return (
    <span className="action-bar-name">
      <label htmlFor={fieldId} className="visually-hidden">
        {t.newName}
      </label>
      <input
        id={fieldId}
        type="text"
        value={draft}
        // Opened on purpose by "Rename": the field takes the focus at once.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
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
      .pdf
    </span>
  );
}

/** "More options": a panel that opens above the bar, closed by Escape or a click elsewhere. */
function MoreOptions({ children }: { readonly children: ReactNode }): React.JSX.Element {
  const t = useMessages(messages);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function handlePointer(event: PointerEvent): void {
      if (!(event.target instanceof Node) || !wrapper.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <span className="more-options" ref={wrapper}>
      <button
        ref={button}
        type="button"
        className="outline-button outline-button-large"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {t.moreOptions}
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} />
      </button>
      <div id={panelId} className="more-options-panel" hidden={!open}>
        {children}
      </div>
    </span>
  );
}
