import { useSyncExternalStore } from 'react';

/**
 * A minimal client-side router on top of the History API (D-030).
 * The server answers every path with index.html (see the Caddyfile).
 */
const NAVIGATE_EVENT = 'zap:navigate';

/** Asked before leaving the page in view; `false` keeps it (unsaved changes, A18). */
type LeaveGuard = () => boolean;

let leaveGuard: LeaveGuard | undefined;
/** The path shown, to come back to when the guard refuses a Back or a Forward. */
let shownPath = typeof window === 'undefined' ? '/' : window.location.pathname;

/**
 * Sets the question asked before the site leaves the page (one at a time: the page in view
 * owns it). `undefined` removes it. The browser's own leaving (reload, closing the tab) is
 * the page's `beforeunload`.
 */
export function setLeaveGuard(guard: LeaveGuard | undefined): void {
  leaveGuard = guard;
  shownPath = window.location.pathname;
}

if (typeof window !== 'undefined') {
  // Added before any subscriber: a refused Back puts the path back before React reads it.
  window.addEventListener('popstate', (event) => {
    if (leaveGuard !== undefined && window.location.pathname !== shownPath && !leaveGuard()) {
      event.stopImmediatePropagation();
      window.history.pushState(null, '', shownPath);
      return;
    }
    shownPath = window.location.pathname;
  });
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(NAVIGATE_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(NAVIGATE_EVENT, onChange);
  };
}

function currentPath(): string {
  return window.location.pathname;
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, currentPath);
}

/** The path last set by `replacePath`, until the page reads it with `isQuietChange`. */
let quietPath: string | undefined;

/**
 * Changes the address in place, without a new history entry nor moving focus or scroll:
 * for a tool whose address names its mode (D-025), when the user switches mode.
 */
export function replacePath(path: string): void {
  window.history.replaceState(null, '', path);
  shownPath = window.location.pathname;
  quietPath = shownPath;
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

/** True once for the path `replacePath` set: the page keeps its focus. */
export function isQuietChange(pathname: string): boolean {
  const quiet = quietPath === pathname;
  quietPath = undefined;
  return quiet;
}

/** Goes to a page of the site; with a `#part`, scrolls to that part once it is shown. */
export function navigate(path: string): void {
  if (leaveGuard !== undefined && !leaveGuard()) {
    return;
  }
  window.history.pushState(null, '', path);
  shownPath = window.location.pathname;
  window.scrollTo(0, 0);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
  const hash = path.indexOf('#');
  if (hash !== -1) {
    const id = decodeURIComponent(path.slice(hash + 1));
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView();
    });
  }
}
