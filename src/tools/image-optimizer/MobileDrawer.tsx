import { useEffect, useRef, type RefObject } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { Icon } from '../../ui/icons';
import { texts } from './texts';

/**
 * The settings on a phone (mockup, mobile): a drawer over the bottom of the image. The cross
 * and Escape close it and give the focus back to "Settings".
 */
export function MobileDrawer({
  id,
  titleId,
  open,
  closeButton,
  onClose,
  children,
}: {
  readonly id: string;
  readonly titleId: string;
  readonly open: boolean;
  readonly closeButton: RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const t = texts[useLocale()].mobile;
  const drawer = useRef<HTMLElement>(null);

  // Escape pressed on any control of the drawer closes it (the keys reach the section).
  useEffect(() => {
    const element = drawer.current;
    if (element === null || !open) {
      return undefined;
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    element.addEventListener('keydown', handleKey);
    return () => {
      element.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  return (
    <section ref={drawer} id={id} className="img-drawer" aria-labelledby={titleId} hidden={!open}>
      <span className="img-drawer-handle" aria-hidden="true" />
      <div className="img-drawer-head">
        <h2 id={titleId}>{t.settings}</h2>
        <button
          ref={closeButton}
          type="button"
          className="icon-button"
          aria-label={t.close}
          onClick={onClose}
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="img-drawer-body">{children}</div>
    </section>
  );
}

/** The bar at the bottom of a phone: "Settings", which opens the drawer, and the main button. */
export function MobileBar({
  drawerId,
  drawerOpen,
  settingsButton,
  onOpen,
  children,
}: {
  readonly drawerId: string;
  readonly drawerOpen: boolean;
  readonly settingsButton: RefObject<HTMLButtonElement | null>;
  readonly onOpen: () => void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const t = texts[useLocale()].mobile;
  return (
    <div className="img-bottom">
      <button
        ref={settingsButton}
        type="button"
        className="btn btn-ghost btn-icon-on-phone"
        aria-expanded={drawerOpen}
        aria-controls={drawerId}
        onClick={onOpen}
      >
        <Icon name="sliders" size={18} />
        <span className="btn-label">{t.settings}</span>
      </button>
      {children}
    </div>
  );
}
