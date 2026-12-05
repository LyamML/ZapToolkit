import { useSyncExternalStore } from 'react';

/**
 * A minimal client-side router on top of the History API (D-030).
 * The server answers every path with index.html (see the Caddyfile).
 */
const NAVIGATE_EVENT = 'zap:navigate';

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

/** Goes to a page of the site; with a `#part`, scrolls to that part once it is shown. */
export function navigate(path: string): void {
  window.history.pushState(null, '', path);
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
