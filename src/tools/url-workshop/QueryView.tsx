import { useId } from 'react';

import { Icon } from '../../ui/icons';
import { CopyButton } from './CopyButton';
import { ParamsCard } from './ParamsCard';
import type { Texts } from './texts';
import type { Copier } from './useCopier';
import type { UrlWorkshopSession, UrlWorkshopState } from './UrlWorkshopSession';

interface QueryViewProps {
  readonly session: UrlWorkshopSession;
  readonly state: UrlWorkshopState;
  readonly t: Texts;
  readonly copier: Copier;
}

/** A query string on its own: read it into a table, or build one from nothing. */
export function QueryView({ session, state, t, copier }: QueryViewProps): React.JSX.Element {
  const id = useId();
  const q = t.query;
  return (
    <>
      <section className="url-card url-input" aria-label={q.field}>
        <div className="url-card-head">
          <h2>
            <label htmlFor={`${id}-query`}>{q.field}</label>
          </h2>
          <CopyButton
            copier={copier}
            id="query"
            text={state.query}
            name={q.field}
            label={t.copy}
            copiedLabel={t.copied}
            accessibleName={q.copy}
            disabled={state.query === ''}
          />
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={state.query === '' && state.queryParams.length === 0}
            onClick={() => {
              session.clear();
              document.getElementById(`${id}-query`)?.focus();
            }}
          >
            <Icon name="eraser" size={16} />
            {t.clear}
          </button>
        </div>
        <textarea
          id={`${id}-query`}
          className="url-field url-address"
          rows={3}
          value={state.query}
          placeholder={q.fieldPlaceholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            session.setQuery(event.target.value);
          }}
        />
        <p className="url-hint" id={`${id}-hint`}>
          {q.fieldHint}
        </p>
      </section>
      <ParamsCard
        params={state.queryParams}
        host=""
        t={t}
        copier={copier}
        onChange={(params) => {
          session.setParams(params);
        }}
        onRemoveTracking={() => {
          session.removeTracking();
        }}
      />
    </>
  );
}
