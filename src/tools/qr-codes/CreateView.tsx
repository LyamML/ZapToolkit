import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { QrLimits } from '../../engines/qr/QrLimits';
import { Icon } from '../../ui/icons';
import { ContentPanel } from './ContentPanel';
import type { CreatorState, QrCreatorSession } from './QrCreatorSession';
import { QrStage } from './QrPreview';
import { StylePanel } from './StylePanel';
import { texts } from './texts';
import { useExports, type Exports } from './useExports';
import { useNarrow } from '../../ui/useNarrow';

interface CreateViewProps {
  /** Create ⇄ Read, on the left of the tool bar. */
  readonly modeSwitch: ReactNode;
  readonly state: CreatorState;
  readonly session: QrCreatorSession;
  readonly limits: QrLimits;
}

/**
 * "Create": the code in the middle, the exports in the tool bar, the settings on the right in
 * a panel that scrolls alone. On a phone, the settings are a drawer and the exports a bar below.
 */
export function CreateView({
  modeSwitch,
  state,
  session,
  limits,
}: CreateViewProps): React.JSX.Element {
  const t = texts[useLocale()].preview;
  const narrow = useNarrow();
  const exports = useExports(state, session, limits);
  const panelId = useId();
  const headingId = useId();
  // The drawer is open on arrival, as on the mockup: the fields come first on a phone too.
  const [drawerOpen, setDrawerOpen] = useState(true);
  const editButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const panels = (
    <>
      <ContentPanel state={state} session={session} />
      <StylePanel state={state} session={session} limits={limits} />
    </>
  );

  return (
    <>
      <div className="qr-toolbar">
        {modeSwitch}
        {!narrow && (
          <div className="qr-toolbar-actions">
            <ExportButtons exports={exports} />
          </div>
        )}
      </div>
      <div className="qr-create">
        <QrStage
          state={state}
          session={session}
          limits={limits}
          exports={exports}
          compact={narrow}
        />
        {narrow ? (
          <section
            id={panelId}
            className="qr-drawer"
            aria-labelledby={headingId}
            hidden={!drawerOpen}
          >
            <span className="qr-drawer-handle" aria-hidden="true" />
            <div className="qr-drawer-head">
              <h2 id={headingId}>{t.panel}</h2>
              <button
                ref={closeButton}
                type="button"
                className="icon-button"
                aria-label={t.close}
                onClick={() => {
                  setDrawerOpen(false);
                  editButton.current?.focus();
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="qr-drawer-body">{panels}</div>
          </section>
        ) : (
          <aside className="qr-side" aria-label={t.panel}>
            {panels}
          </aside>
        )}
      </div>
      {narrow && (
        <div className="qr-bottom">
          <button
            ref={editButton}
            type="button"
            className="btn btn-ghost"
            aria-expanded={drawerOpen}
            aria-controls={panelId}
            onClick={() => {
              setDrawerOpen(true);
              // The drawer shows on the next paint; its close button takes the focus then.
              requestAnimationFrame(() => closeButton.current?.focus());
            }}
          >
            <Icon name="sliders" size={18} />
            <span className="qr-bottom-label">{t.edit}</span>
          </button>
          <button
            type="button"
            className="btn btn-accent qr-bottom-main"
            disabled={!exports.ready || exports.tooSmall}
            onClick={() => void exports.png()}
          >
            <Icon name="download" size={18} />
            <span className="qr-bottom-label">{t.png}</span>
          </button>
          <MoreExports exports={exports} />
        </div>
      )}
    </>
  );
}

/** Copy, SVG, then PNG, the main one (mockup, tool bar). */
function ExportButtons({ exports }: { readonly exports: Exports }): React.JSX.Element {
  const t = texts[useLocale()].preview;
  return (
    <>
      {exports.canCopy && (
        <button
          type="button"
          className="btn btn-ghost btn-small"
          disabled={!exports.ready || exports.tooSmall}
          onClick={() => void exports.copy()}
        >
          <Icon name="copy" size={18} />
          {t.copy}
        </button>
      )}
      <button
        type="button"
        className="btn btn-ghost btn-small"
        disabled={!exports.ready}
        onClick={() => void exports.svg()}
      >
        <Icon name="download" size={18} />
        {t.svg}
      </button>
      <button
        type="button"
        className="btn btn-accent"
        disabled={!exports.ready || exports.tooSmall}
        onClick={() => void exports.png()}
      >
        <Icon name="download" size={18} />
        {t.png}
      </button>
    </>
  );
}

/** "···" on a phone: SVG and copy, in a panel above the bar, closed by Escape or elsewhere. */
function MoreExports({ exports }: { readonly exports: Exports }): React.JSX.Element {
  const t = texts[useLocale()].preview;
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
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

  function choose(work: () => Promise<void>): void {
    setOpen(false);
    button.current?.focus();
    void work();
  }

  return (
    <div className="qr-more" ref={wrapper}>
      <button
        ref={button}
        type="button"
        className="btn btn-ghost qr-more-button"
        aria-label={t.more}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Icon name="dots" size={18} />
      </button>
      <div id={menuId} className="qr-more-panel" hidden={!open}>
        <button
          type="button"
          className="qr-more-item"
          disabled={!exports.ready}
          onClick={() => {
            choose(exports.svg);
          }}
        >
          <Icon name="download" size={18} />
          {t.svg}
        </button>
        {exports.canCopy && (
          <button
            type="button"
            className="qr-more-item"
            disabled={!exports.ready || exports.tooSmall}
            onClick={() => {
              choose(exports.copy);
            }}
          >
            <Icon name="copy" size={18} />
            {t.copy}
          </button>
        )}
      </div>
    </div>
  );
}
