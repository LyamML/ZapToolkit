import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Room between the icon and its tooltip, in CSS pixels (shell.css draws the bridge). */
const GAP = 10;

interface RailTipProps {
  /** The name of the icon, the same as its `aria-label`. */
  readonly label: string;
  /** A keyboard shortcut drawn after the name, such as Ctrl K. */
  readonly shortcut?: string;
  /** The icon: a link or a button. */
  readonly children: ReactNode;
}

interface Place {
  readonly top: number;
  readonly left: number;
}

/** Hides the tooltip shown, if any: the rail shows one at a time. */
let hideShown: (() => void) | null = null;

/** Whether the browser draws a focus ring here; true where it cannot tell (jsdom). */
function matchesFocusVisible(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * Wraps an icon of the rail and shows its name on its right, on hover and on keyboard
 * focus (D-049). Escape closes it; it stays while the pointer moves onto it (WCAG 1.4.13).
 * It is drawn in `position: fixed`, so the scrolling list of families does not cut it.
 * It repeats the `aria-label` of the icon, so assistive tech does not read it twice.
 */
export function RailTip({ label, shortcut, children }: RailTipProps): React.JSX.Element {
  const slot = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<Place | null>(null);

  // Native listeners: the slot only watches its icon, it is not a control itself.
  useEffect(() => {
    const element = slot.current;
    if (element === null) {
      return undefined;
    }
    const slotElement = element;
    function hide(): void {
      setPlace(null);
      if (hideShown === hide) {
        hideShown = null;
      }
    }
    function show(): void {
      // One tooltip at a time: hovering an icon hides the one of the focused icon.
      if (hideShown !== hide) {
        hideShown?.();
      }
      hideShown = hide;
      const box = slotElement.getBoundingClientRect();
      setPlace({ top: box.top + box.height / 2, left: box.right + GAP });
    }
    function showOnKeyboardFocus(event: FocusEvent): void {
      // Not when a click moved the focus here (the expand button): the pointer is elsewhere.
      if (event.target instanceof Element && matchesFocusVisible(event.target)) {
        show();
      }
    }
    element.addEventListener('mouseenter', show);
    element.addEventListener('focusin', showOnKeyboardFocus);
    element.addEventListener('mouseleave', hide);
    element.addEventListener('focusout', hide);
    return () => {
      element.removeEventListener('mouseenter', show);
      element.removeEventListener('focusin', showOnKeyboardFocus);
      element.removeEventListener('mouseleave', hide);
      element.removeEventListener('focusout', hide);
      hide();
    };
  }, []);

  // While shown: Escape closes it, and so does a scroll, which would leave it behind.
  const shown = place !== null;
  useEffect(() => {
    if (!shown) {
      return undefined;
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setPlace(null);
      }
    }
    function handleScroll(): void {
      setPlace(null);
    }
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [shown]);

  return (
    <span ref={slot} className="rail-slot">
      {children}
      {place !== null && (
        <span className="rail-tip" aria-hidden="true" style={{ top: place.top, left: place.left }}>
          <span>{label}</span>
          {shortcut !== undefined && <span className="kbd">{shortcut}</span>}
        </span>
      )}
    </span>
  );
}
