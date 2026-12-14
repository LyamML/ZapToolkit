import { useId } from 'react';

import { TRACKING_GROUPS } from '../../engines/url/Tracking';
import { Icon } from '../../ui/icons';
import { CopyButton } from './CopyButton';
import type { Texts } from './texts';
import type { Copier } from './useCopier';
import type { UrlWorkshopSession, UrlWorkshopState } from './UrlWorkshopSession';

interface CleanViewProps {
  readonly session: UrlWorkshopSession;
  readonly state: UrlWorkshopState;
  readonly t: Texts;
  readonly copier: Copier;
}

/** One address or a list: what the tracking parameters were, and what stays. */
export function CleanView({ session, state, t, copier }: CleanViewProps): React.JSX.Element {
  const id = useId();
  const c = t.clean;
  const { rows, text, removedCount } = state.cleaned;
  return (
    <>
      <section className="url-card url-input" aria-label={c.input}>
        <div className="url-card-head">
          <h2>
            <label htmlFor={`${id}-batch`}>{c.input}</label>
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={state.batch === '' && state.extraNames === ''}
            onClick={() => {
              session.clear();
              document.getElementById(`${id}-batch`)?.focus();
            }}
          >
            <Icon name="eraser" size={16} />
            {t.clear}
          </button>
        </div>
        <textarea
          id={`${id}-batch`}
          className="url-field url-address"
          rows={5}
          value={state.batch}
          placeholder={c.placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          wrap="off"
          aria-describedby={`${id}-batch-hint`}
          onChange={(event) => {
            session.setBatch(event.target.value);
          }}
        />
        <p className="url-hint" id={`${id}-batch-hint`}>
          {c.inputHint}
        </p>
        <div className="url-labelled">
          <label htmlFor={`${id}-extra`}>{c.extra}</label>
          <input
            id={`${id}-extra`}
            className="url-field"
            type="text"
            value={state.extraNames}
            placeholder={c.extraPlaceholder}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-describedby={`${id}-extra-hint`}
            onChange={(event) => {
              session.setExtraNames(event.target.value);
            }}
          />
          <p className="url-hint" id={`${id}-extra-hint`}>
            {c.extraHint}
          </p>
        </div>
      </section>

      {rows.length > 0 && (
        <section className="url-card" aria-labelledby={`${id}-result`}>
          <div className="url-card-head">
            <h2 id={`${id}-result`}>{c.result}</h2>
            <CopyButton
              copier={copier}
              id="all"
              text={text}
              name={c.result}
              label={c.copyAll}
              copiedLabel={t.copied}
              accessibleName={c.copyAll}
            />
          </div>
          <p className="url-summary" role="status">
            {c.summary(removedCount, rows.length)}
          </p>
          <ol className="url-rows">
            {rows.map((row, index) => (
              <li key={index} className={`is-${row.kind}`}>
                {row.kind === 'invalid' ? (
                  <>
                    <p className="url-row-line">
                      <Icon name="alert" size={16} />
                      <span>{c.invalid[row.reason]}</span>
                    </p>
                    <code className="url-value">{row.input}</code>
                  </>
                ) : (
                  <>
                    <div className="url-row-line">
                      <code className="url-value">{row.output}</code>
                      <CopyButton
                        copier={copier}
                        id={`row-${String(index)}`}
                        text={row.output}
                        name={row.output}
                        label={t.copy}
                        copiedLabel={t.copied}
                        accessibleName={c.copyOne}
                        iconOnly
                      />
                    </div>
                    {row.kind === 'cleaned' ? (
                      <ul className="url-removed" aria-label={c.removed}>
                        {row.removed.map((param, position) => (
                          <li key={position}>
                            <s>
                              {param.name}
                              {param.value === '' ? '' : `=${param.value}`}
                            </s>
                            <small>
                              {param.group === undefined ? c.yours : t.groups[param.group]}
                            </small>
                          </li>
                        ))}
                        {row.assumedScheme && <li className="url-note">{c.assumed}</li>}
                      </ul>
                    ) : (
                      <p className="url-hint">{c.unchanged}</p>
                    )}
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <details className="url-card url-list">
        <summary>
          <h2>{c.listTitle}</h2>
        </summary>
        <p className="url-hint">{c.listIntro}</p>
        <dl>
          {TRACKING_GROUPS.map((group) => (
            <div key={group.id}>
              <dt>
                {t.groups[group.id]}
                {group.hosts !== undefined && (
                  <small>
                    {' '}
                    · {c.onlyOn} {group.hosts.join(', ')}
                  </small>
                )}
              </dt>
              <dd>
                {group.names.map((name) => (
                  <code key={name}>{name}</code>
                ))}
                {group.prefixes.map((prefix) => (
                  <code key={prefix}>{prefix}…</code>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}
