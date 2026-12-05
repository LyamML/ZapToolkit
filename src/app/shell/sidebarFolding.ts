import { StoredState } from '../local/StoredState';

/**
 * Whether the sidebar is collapsed into a rail of icons on a computer screen (D-049);
 * kept in this browser (D-036). Phones have the bottom bar instead and ignore it.
 */
export function sidebarFolding(storage: Storage): StoredState<boolean> {
  return new StoredState(storage, 'zap.sidebar', {
    empty: false,
    parse: (data) => data === 'folded',
    serialize: (folded) => (folded ? 'folded' : 'open'),
  });
}
