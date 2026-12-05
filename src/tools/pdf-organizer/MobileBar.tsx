import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { defineMessages, useMessages } from '../../app/i18n/translations';
import { Icon, type IconName } from '../../ui/icons';
import {
  AllPagesActions,
  FilesList,
  SelectionActions,
  SplitForm,
  type PanelModel,
} from './ActionPanel';
import { PagePicker } from './PagePicker';
import { useSelectionTitle } from './useSelectionTitle';
import { NameField, SaveButton, type NameFieldProps } from './OrganizerToolbar';

const messages = defineMessages({
  en: {
    actions: 'Actions',
    save: 'Save',
    close: 'Close',
    back: 'Back',
    pick: 'Select by number',
    allPages: 'All pages',
    split: 'Split into several files',
    files: 'Your files',
  },
  fr: {
    actions: 'Actions',
    save: 'Enregistrer',
    close: 'Fermer',
    back: 'Retour',
    pick: 'Sélectionner par numéros',
    allPages: 'Toutes les pages',
    split: 'Découper en plusieurs fichiers',
    files: 'Tes fichiers',
  },
});

type DrawerView = 'main' | 'pick' | 'all' | 'split' | 'files';

interface MobileBarProps {
  readonly model: PanelModel;
  readonly name: NameFieldProps;
  readonly saveLabel: string;
  readonly saveDisabled: boolean;
  /** Starts saving; false when the split cannot be made (its error is then shown). */
  readonly onSave: () => boolean;
  /** An error of the split, shown in the save window too. */
  readonly splitError: string;
}

/**
 * On a phone (D-045): a bar at the bottom of the screen, "Actions" and "Save". "Actions"
 * opens a drawer with the actions of the selection, then the other sections; "Save" opens
 * a window that asks for the name of the file. Hidden on a computer by the style sheet.
 */
export function MobileBar({
  model,
  name,
  saveLabel,
  saveDisabled,
  onSave,
  splitError,
}: MobileBarProps): React.JSX.Element {
  const t = useMessages(messages);
  const [open, setOpen] = useState<'actions' | 'save' | undefined>(undefined);
  const [view, setView] = useState<DrawerView>('main');
  const actionsButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const title = useSelectionTitle(model.state.selection.size);
  const selected = model.state.selection.size;

  // Once a sheet has left the page, its button takes the focus back.
  const opener = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (open === undefined && opener.current !== null) {
      opener.current.focus();
      opener.current = null;
    }
  }, [open]);

  function close(): void {
    opener.current = open === 'save' ? saveButton.current : actionsButton.current;
    setOpen(undefined);
    setView('main');
  }

  const rows: [DrawerView, IconName, string][] = [
    ['pick', 'hash', t.pick],
    ['all', 'swap', t.allPages],
    ['split', 'scissors', t.split],
    ['files', 'copy', t.files],
  ];

  return (
    <div className="m-bottom">
      <button
        ref={actionsButton}
        type="button"
        className="btn btn-ghost"
        aria-haspopup="dialog"
        aria-expanded={open === 'actions'}
        onClick={() => {
          setOpen('actions');
        }}
      >
        <Icon name="sliders" size={18} />
        {t.actions}
        {selected > 0 && (
          <span className="sec-count" aria-hidden="true">
            {selected}
          </span>
        )}
      </button>
      <button
        ref={saveButton}
        type="button"
        className="btn btn-accent"
        aria-haspopup="dialog"
        aria-expanded={open === 'save'}
        disabled={saveDisabled}
        onClick={() => {
          setOpen('save');
        }}
      >
        <Icon name="download" size={18} />
        {t.save}
      </button>

      {open === 'actions' && (
        <Sheet
          title={view === 'main' ? title : (rows.find(([id]) => id === view)?.[2] ?? title)}
          closeLabel={t.close}
          onClose={close}
          back={
            view === 'main'
              ? undefined
              : {
                  label: t.back,
                  onBack: () => {
                    setView('main');
                  },
                }
          }
        >
          {view === 'main' && (
            <>
              <div className="m-selection">
                <SelectionActions model={model} hidePicker />
              </div>
              <ul className="m-rows">
                {rows.map(([id, icon, label]) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => {
                        setView(id);
                      }}
                    >
                      <Icon name={icon} size={18} />
                      {label}
                      {id === 'files' && (
                        <span className="sec-count" aria-hidden="true">
                          {model.state.sources.length}
                        </span>
                      )}
                      <Icon name="chevron-right" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {view === 'pick' && <PagePicker onSelect={model.onSelectPages} />}
          {view === 'all' && <AllPagesActions model={model} />}
          {view === 'split' && (
            <>
              <button
                type="button"
                role="switch"
                className="m-switch"
                aria-checked={model.split.on}
                onClick={model.split.onToggle}
              >
                {t.split}
                <span
                  className={`org-switch${model.split.on ? ' is-on' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {model.split.on && <SplitForm split={model.split} />}
            </>
          )}
          {view === 'files' && <FilesList model={model} />}
        </Sheet>
      )}

      {open === 'save' && (
        <Sheet title={t.save} closeLabel={t.close} onClose={close}>
          <div className="m-save">
            <NameField {...name} />
            {splitError !== '' && (
              <p className="field-error" role="alert">
                {splitError}
              </p>
            )}
            <SaveButton
              label={saveLabel}
              disabled={saveDisabled}
              onSave={() => {
                // A split that cannot be made keeps the window open, with its error.
                if (onSave()) {
                  close();
                }
              }}
            />
          </div>
        </Sheet>
      )}
    </div>
  );
}

interface SheetProps {
  readonly title: string;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly back?: { readonly label: string; readonly onBack: () => void } | undefined;
  readonly children: ReactNode;
}

/**
 * A drawer from the bottom of the screen: a modal dialog, so the page behind is inert and
 * Escape closes it. Tab stays inside.
 */
function Sheet({ title, closeLabel, onClose, back, children }: SheetProps): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  /** Closes the dialog first: while it is modal, the page behind cannot take the focus. */
  const close = useCallback(() => {
    dialog.current?.close();
    onClose();
  }, [onClose]);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) {
      return undefined;
    }
    if (!element.open) {
      element.showModal();
    }
    function handleClick(event: MouseEvent): void {
      // A click on the dialog itself, not on its content, lands on the backdrop.
      if (event.target === element) {
        close();
      }
    }
    element.addEventListener('click', handleClick);
    element.addEventListener('keydown', keepFocusInside);
    return () => {
      element.removeEventListener('click', handleClick);
      element.removeEventListener('keydown', keepFocusInside);
    };
  }, [close]);

  return (
    <dialog
      ref={dialog}
      className="m-sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="m-sheet-inner">
        <span className="m-handle" aria-hidden="true" />
        <div className="m-sheet-head">
          {back !== undefined && (
            <button
              type="button"
              className="icon-button"
              aria-label={back.label}
              onClick={back.onBack}
            >
              <Icon name="chevron-right" size={20} />
            </button>
          )}
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label={closeLabel} onClick={close}>
            <Icon name="close" size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Tab from the last control goes back to the first, Shift Tab from the first to the last. */
function keepFocusInside(this: HTMLDialogElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') {
    return;
  }
  const controls = [
    ...this.querySelectorAll<HTMLElement>('input, button, label[class*="btn"]'),
  ].filter((control) => !control.hasAttribute('disabled'));
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (first === undefined || last === undefined) {
    return;
  }
  const edge = event.shiftKey ? first : last;
  if (document.activeElement === edge) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
