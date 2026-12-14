import { useId } from 'react';

import { REQUIRED_UTM_FIELDS, UTM_FIELDS, type UtmField } from '../../engines/url/UtmBuilder';
import { Icon } from '../../ui/icons';
import { CopyButton } from './CopyButton';
import type { Texts } from './texts';
import type { Copier } from './useCopier';
import type { UrlWorkshopSession, UrlWorkshopState } from './UrlWorkshopSession';

interface UtmViewProps {
  readonly session: UrlWorkshopSession;
  readonly state: UrlWorkshopState;
  readonly t: Texts;
  readonly copier: Copier;
}

/** The usual media of a campaign, offered while typing the medium. */
const MEDIA = ['email', 'cpc', 'social', 'banner', 'affiliate', 'referral', 'display', 'sms'];

/** The campaign fields of a link, and the tagged address they make. */
export function UtmView({ session, state, t, copier }: UtmViewProps): React.JSX.Element {
  const id = useId();
  const u = t.utm;
  const { utmResult: result } = state;
  const listed = (names: readonly UtmField[]): string =>
    names.map((name) => `utm_${name}`).join(', ');
  return (
    <>
      <section className="url-card url-input" aria-label={u.address}>
        <div className="url-card-head">
          <h2>
            <label htmlFor={`${id}-address`}>{u.address}</label>
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={
              state.utmAddress === '' && UTM_FIELDS.every((field) => state.utm[field] === '')
            }
            onClick={() => {
              session.clear();
              document.getElementById(`${id}-address`)?.focus();
            }}
          >
            <Icon name="eraser" size={16} />
            {t.clear}
          </button>
        </div>
        <input
          id={`${id}-address`}
          className="url-field"
          type="text"
          value={state.utmAddress}
          placeholder={u.addressPlaceholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-describedby={`${id}-address-state`}
          aria-invalid={result.kind === 'invalid'}
          onChange={(event) => {
            session.setUtmAddress(event.target.value);
          }}
        />
        <p
          id={`${id}-address-state`}
          className={`url-state${result.kind === 'invalid' ? ' is-bad' : ''}`}
          role="status"
        >
          {result.kind === 'invalid' && (
            <>
              <Icon name="alert" size={18} />
              {u.problems[result.reason]}
            </>
          )}
          {result.kind === 'ok' && result.assumedScheme && u.assumed}
        </p>
        <div className="url-grid">
          {UTM_FIELDS.map((field) => (
            <div key={field} className="url-labelled">
              <label htmlFor={`${id}-${field}`}>
                {u.fields[field]}
                {REQUIRED_UTM_FIELDS.includes(field) && <small> · {u.required}</small>}
              </label>
              <input
                id={`${id}-${field}`}
                className="url-field"
                type="text"
                value={state.utm[field]}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                list={field === 'medium' ? `${id}-media` : undefined}
                aria-describedby={`${id}-${field}-hint`}
                onChange={(event) => {
                  session.setUtmField(field, event.target.value);
                }}
              />
              <p className="url-hint" id={`${id}-${field}-hint`}>
                {u.hints[field]}
              </p>
            </div>
          ))}
        </div>
        <datalist id={`${id}-media`}>
          {MEDIA.map((medium) => (
            <option key={medium} value={medium} />
          ))}
        </datalist>
      </section>

      <section className="url-card" aria-labelledby={`${id}-result`}>
        <div className="url-card-head">
          <h2 id={`${id}-result`}>{u.result}</h2>
          <CopyButton
            copier={copier}
            id="utm"
            text={result.kind === 'ok' ? result.href : ''}
            name={u.result}
            label={t.copy}
            copiedLabel={t.copied}
            accessibleName={u.copy}
            disabled={result.kind !== 'ok'}
          />
        </div>
        {result.kind === 'ok' ? (
          <>
            <code className="url-value url-output" aria-label={u.result}>
              {result.href}
            </code>
            <ul className="url-notes">
              {result.missing.length > 0 && (
                <li className="is-warn">
                  <Icon name="alert" size={16} />
                  {u.missing(listed(result.missing))}
                </li>
              )}
              {result.replaced.length > 0 && (
                <li>
                  <Icon name="info" size={16} />
                  {u.replaced(result.replaced.join(', '))}
                </li>
              )}
              {result.notes.map((note) => (
                <li key={`${note.field}-${note.note}`} className="is-warn">
                  <Icon name="alert" size={16} />
                  {u.notes[note.note](`utm_${note.field}`)}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="url-hint">{u.empty}</p>
        )}
      </section>
    </>
  );
}
