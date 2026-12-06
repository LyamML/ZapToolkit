import type { RefObject } from 'react';

import { Icon } from '../../ui/icons';
import type { SearchState } from './editorTypes';
import type { EditorMessages } from './messages';

interface SearchBarProps {
  readonly t: EditorMessages;
  readonly search: SearchState;
  readonly input: RefObject<HTMLInputElement | null>;
  /** The result shown is on the page in view: it can be replaced. */
  readonly canReplace: boolean;
  readonly onQuery: (query: string) => void;
  readonly onStep: (by: 1 | -1) => void;
  readonly onReplace: () => void;
  readonly onClose: () => void;
}

/** "Find" (A14, Ctrl F): above the page, Enter and Shift Enter go from one result to the next. */
export function SearchBar({
  t,
  search,
  input,
  canReplace,
  onQuery,
  onStep,
  onReplace,
  onClose,
}: SearchBarProps): React.JSX.Element {
  return (
    <div className="ed-search" role="search">
      <label className="visually-hidden" htmlFor="ed-search-input">
        {t.searchLabel}
      </label>
      <Icon name="search" size={18} />
      <input
        id="ed-search-input"
        ref={input}
        className="inp"
        value={search.query}
        maxLength={200}
        onChange={(event) => {
          onQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            onStep(event.shiftKey ? -1 : 1);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
        }}
      />
      <span className="ed-search-count" aria-live="polite">
        {search.query.trim() === ''
          ? ''
          : t.searchCount(
              search.matches.length === 0 ? 0 : search.index + 1,
              search.matches.length,
            )}
      </span>
      <button
        type="button"
        className="icon-button"
        aria-label={t.searchPrevious}
        disabled={search.matches.length === 0}
        onClick={() => {
          onStep(-1);
        }}
      >
        <span className="ed-flip-up">
          <Icon name="expand" size={18} />
        </span>
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t.searchNext}
        disabled={search.matches.length === 0}
        onClick={() => {
          onStep(1);
        }}
      >
        <Icon name="expand" size={18} />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-small"
        disabled={!canReplace}
        onClick={onReplace}
      >
        {t.replaceThis}
      </button>
      <button type="button" className="icon-button" aria-label={t.searchClose} onClick={onClose}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
