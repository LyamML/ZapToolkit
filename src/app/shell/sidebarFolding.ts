import { StoredState } from '../local/StoredState';

/** Whether the sidebar is folded on a computer screen; kept in this browser (D-036). */
export function sidebarFolding(storage: Storage): StoredState<boolean> {
  return new StoredState(storage, 'zap.sidebar', {
    empty: false,
    parse: (data) => data === 'folded',
    serialize: (folded) => (folded ? 'folded' : 'open'),
  });
}

/** Below this width the sidebar is a drawer over the page (shell.css). */
const NARROW = '(max-width: 899px)';

export function isNarrowScreen(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches;
}
