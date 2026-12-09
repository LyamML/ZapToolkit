import type { RefObject } from 'react';

import { Icon } from '../../ui/icons';
import { MAX_ZOOM, MIN_ZOOM } from '../pdf-editor/editorHelpers';
import { PdfInput } from '../pdf-editor/EmptyScreen';
import type { RedactMessages } from './messages';

interface RedactDocBarProps {
  readonly t: RedactMessages;
  readonly busy: boolean;
  /** The file is made: the main button saves it. */
  readonly done: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly zoom: number;
  readonly pageText: string;
  /** The page as "3/12", for the narrowest phones. */
  readonly pageShort: string;
  readonly pagesOpen: boolean;
  readonly searchOpen: boolean;
  readonly searchButton: RefObject<HTMLButtonElement | null>;
  readonly fileName: string;
  /** Pages with a zone: the label of the redact button. */
  readonly touched: number;
  /** More pages than one pass takes (E4): the button says so and does nothing. */
  readonly tooMany: boolean;
  readonly onFiles: (files: readonly File[]) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onZoom: (by: 1 | -1) => void;
  readonly onFit: () => void;
  readonly onPages: () => void;
  readonly onSearch: () => void;
  readonly onFileName: (name: string) => void;
  readonly onRedact: () => void;
  readonly onSave: () => void;
}

/** The bar above the page (mock-up screens 1 and 3): open, undo, zoom, find, name, action. */
export function RedactDocBar({ searchButton, ...props }: RedactDocBarProps): React.JSX.Element {
  const { t, zoom, done } = props;
  return (
    <div className="ed-docbar">
      <PdfInput
        className="btn btn-ghost btn-small ed-desk"
        disabled={props.busy}
        onFiles={props.onFiles}
      >
        <Icon name="folder" size={18} />
        {t.open}
      </PdfInput>
      <span className="org-sep ed-desk" aria-hidden="true" />
      <button
        type="button"
        className="icon-button"
        aria-label={t.undo}
        disabled={!props.canUndo || done}
        onClick={props.onUndo}
      >
        <Icon name="undo" size={18} />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t.redo}
        disabled={!props.canRedo || done}
        onClick={props.onRedo}
      >
        <Icon name="redo" size={18} />
      </button>
      <span className="org-sep ed-desk" aria-hidden="true" />
      <button
        type="button"
        className="icon-button"
        aria-label={t.zoomOut}
        disabled={zoom <= MIN_ZOOM}
        onClick={() => {
          props.onZoom(-1);
        }}
      >
        <Icon name="zoomOut" size={18} />
      </button>
      <span className="ed-zoom ed-desk">{`${String(Math.round(zoom * 100))}\u00a0%`}</span>
      <button
        type="button"
        className="icon-button"
        aria-label={t.zoomIn}
        disabled={zoom >= MAX_ZOOM}
        onClick={() => {
          props.onZoom(1);
        }}
      >
        <Icon name="zoomIn" size={18} />
      </button>
      <button
        type="button"
        className="icon-button ed-desk"
        aria-label={t.fitWidth}
        onClick={props.onFit}
      >
        <Icon name="fit" size={18} />
      </button>
      <span className="org-sep ed-desk" aria-hidden="true" />
      <span className="ed-phone ed-docbar-page">
        <span className="ed-page-long">{props.pageText}</span>
        <span className="ed-page-short" aria-hidden="true">
          {props.pageShort}
        </span>
      </span>
      <button
        type="button"
        className="icon-button ed-phone"
        aria-label={t.pages}
        aria-expanded={props.pagesOpen}
        onClick={props.onPages}
      >
        <Icon name="copy" size={18} />
      </button>
      <button
        ref={searchButton}
        type="button"
        className="icon-button"
        aria-label={t.find}
        aria-expanded={props.searchOpen}
        disabled={done}
        onClick={props.onSearch}
      >
        <Icon name="search" size={18} />
      </button>
      <span className="org-spacer" />
      <label className="org-name ed-desk">
        <span className="visually-hidden">{t.fileName}</span>
        <input
          value={props.fileName}
          maxLength={120}
          onChange={(event) => {
            props.onFileName(event.target.value.replace(/[\\/:*?"<>|]/g, ''));
          }}
        />
        <span>.pdf</span>
      </label>
      {done ? (
        <button type="button" className="btn btn-accent btn-small ed-desk" onClick={props.onSave}>
          <Icon name="download" size={18} />
          {t.save}
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-ink btn-small ed-desk"
          disabled={props.touched === 0 || props.tooMany || props.busy}
          onClick={props.onRedact}
        >
          <Icon name="redact" size={18} />
          {props.tooMany ? t.redactTooMany(100) : t.redactButton(props.touched)}
        </button>
      )}
    </div>
  );
}
