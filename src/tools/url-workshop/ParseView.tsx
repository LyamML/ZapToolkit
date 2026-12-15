import { useId } from 'react';

import {
  segmentOf,
  segmentText,
  type BuildResult,
  type UrlParts,
} from '../../engines/url/UrlParts';
import { Icon } from '../../ui/icons';
import { CopyButton } from './CopyButton';
import { movedBy, removedAt, replacedAt } from './listEdit';
import { ParamsCard } from './ParamsCard';
import type { Texts } from './texts';
import type { Copier } from './useCopier';
import type { AddressReading, UrlWorkshopSession } from './UrlWorkshopSession';

interface ParseViewProps {
  readonly session: UrlWorkshopSession;
  readonly address: string;
  readonly reading: AddressReading;
  readonly t: Texts;
  readonly copier: Copier;
}

/** The address, then each of its parts, every one editable. */
export function ParseView({
  session,
  address,
  reading,
  t,
  copier,
}: ParseViewProps): React.JSX.Element {
  const id = useId();
  const a = t.address;
  return (
    <>
      <section className="url-card url-input" aria-label={a.label}>
        <div className="url-card-head">
          <h2>
            <label htmlFor={`${id}-address`}>{a.label}</label>
          </h2>
          <CopyButton
            copier={copier}
            id="address"
            text={address}
            name={a.label}
            label={t.copy}
            copiedLabel={t.copied}
            accessibleName={a.copy}
            disabled={reading.status !== 'read' || !reading.built.ok}
          />
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={address === ''}
            onClick={() => {
              session.clear();
              document.getElementById(`${id}-address`)?.focus();
            }}
          >
            <Icon name="eraser" size={16} />
            {t.clear}
          </button>
        </div>
        <textarea
          id={`${id}-address`}
          className="url-field url-address"
          rows={3}
          value={address}
          placeholder={a.placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-describedby={`${id}-state`}
          aria-invalid={reading.status === 'invalid'}
          onChange={(event) => {
            session.setAddress(event.target.value);
          }}
        />
        <p
          id={`${id}-state`}
          className={`url-state${reading.status === 'invalid' ? ' is-bad' : ''}`}
          role="status"
        >
          {reading.status === 'invalid' && (
            <>
              <Icon name="alert" size={18} />
              {a.problems[reading.reason]}
            </>
          )}
          {reading.status === 'read' && reading.assumedScheme && a.assumed}
        </p>
      </section>

      {reading.status === 'read' && (
        <>
          <PartsCard session={session} parts={reading.parts} built={reading.built} t={t} />
          <PathCard session={session} parts={reading.parts} t={t} />
          <ParamsCard
            params={reading.parts.params}
            host={reading.parts.host}
            t={t}
            copier={copier}
            onChange={(params) => {
              session.setParams(params);
            }}
            onRemoveTracking={() => {
              session.removeTracking();
            }}
          />
          <FragmentCard session={session} parts={reading.parts} t={t} />
        </>
      )}
    </>
  );
}

interface PartProps {
  readonly session: UrlWorkshopSession;
  readonly parts: UrlParts;
  readonly t: Texts;
}

function TextField({
  label,
  value,
  placeholder,
  onChange,
  describedBy,
  invalid = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly placeholder?: string;
  readonly describedBy?: string;
  readonly invalid?: boolean;
  readonly onChange: (value: string) => void;
}): React.JSX.Element {
  const id = useId();
  return (
    <div className="url-labelled">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="url-field"
        type="text"
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        aria-describedby={describedBy}
        aria-invalid={invalid}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}

function PartsCard({
  session,
  parts,
  built,
  t,
}: PartProps & { readonly built: BuildResult }): React.JSX.Element {
  const id = useId();
  const p = t.parts;
  const hasCredentials = parts.username !== '' || parts.password !== '';
  return (
    <section className="url-card" aria-labelledby={`${id}-title`}>
      <div className="url-card-head">
        <h2 id={`${id}-title`}>{p.title}</h2>
      </div>
      <div className="url-grid">
        <TextField
          label={p.scheme}
          value={parts.protocol}
          invalid={!built.ok && built.reason === 'scheme'}
          onChange={(protocol) => {
            session.setParts({ protocol });
          }}
        />
        {parts.opaquePath === undefined ? (
          <>
            <TextField
              label={p.port}
              value={parts.port}
              placeholder={p.portPlaceholder}
              invalid={!built.ok && built.reason === 'port'}
              onChange={(port) => {
                session.setParts({ port });
              }}
            />
            <div className="url-wide">
              <TextField
                label={p.host}
                value={parts.host}
                describedBy={`${id}-host`}
                invalid={!built.ok && built.reason === 'host'}
                onChange={(host) => {
                  session.setParts({ host });
                }}
              />
              <p className="url-hint" id={`${id}-host`}>
                {built.ok && built.asciiHost !== built.unicodeHost ? (
                  <>
                    <span>
                      {p.letters('')}
                      <code>{built.unicodeHost}</code>
                    </span>
                    <span>
                      {p.punycode('')}
                      <code>{built.asciiHost}</code>
                    </span>
                  </>
                ) : null}
              </p>
            </div>
            <TextField
              label={p.user}
              value={parts.username}
              onChange={(username) => {
                session.setParts({ username });
              }}
            />
            <TextField
              label={p.password}
              value={parts.password}
              onChange={(password) => {
                session.setParts({ password });
              }}
            />
          </>
        ) : null}
      </div>
      {hasCredentials && (
        <p className="url-state is-warn">
          <Icon name="alert" size={18} />
          {t.address.credentials}
        </p>
      )}
      <p className={`url-state${built.ok ? '' : ' is-bad'}`} role="alert">
        {!built.ok && (
          <>
            <Icon name="alert" size={18} />
            {p.rebuildFailed[built.reason]}
          </>
        )}
      </p>
    </section>
  );
}

function PathCard({ session, parts, t }: PartProps): React.JSX.Element {
  const id = useId();
  const p = t.path;
  const { segments } = parts;
  const setSegments = (next: readonly string[]): void => {
    session.setParts({ segments: next });
  };
  return (
    <section className="url-card" aria-labelledby={`${id}-title`}>
      <div className="url-card-head">
        <h2 id={`${id}-title`}>{p.title}</h2>
      </div>
      {parts.opaquePath !== undefined ? (
        <TextField
          label={p.opaque}
          value={parts.opaquePath}
          onChange={(opaquePath) => {
            session.setParts({ opaquePath });
          }}
        />
      ) : (
        <>
          {segments.length === 0 ? (
            <p className="url-hint">{p.none}</p>
          ) : (
            <ol className="url-params url-segments">
              {segments.map((raw, index) => (
                <li key={index}>
                  <span className="url-param-index" aria-hidden="true">
                    /
                  </span>
                  <input
                    className="url-field"
                    type="text"
                    value={segmentText(raw)}
                    aria-label={p.segment(index + 1)}
                    spellCheck={false}
                    autoComplete="off"
                    autoCapitalize="off"
                    onChange={(event) => {
                      setSegments(replacedAt(segments, index, segmentOf(event.target.value)));
                    }}
                  />
                  <span className="url-param-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-small url-icon-button"
                      aria-label={`${t.moveUp} · ${p.segment(index + 1)}`}
                      title={t.moveUp}
                      disabled={index === 0}
                      onClick={() => {
                        setSegments(movedBy(segments, index, -1));
                      }}
                    >
                      <Icon name="chevron-up" size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small url-icon-button"
                      aria-label={`${t.moveDown} · ${p.segment(index + 1)}`}
                      title={t.moveDown}
                      disabled={index === segments.length - 1}
                      onClick={() => {
                        setSegments(movedBy(segments, index, 1));
                      }}
                    >
                      <Icon name="chevron-down" size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small url-icon-button"
                      aria-label={`${t.remove} · ${p.segment(index + 1)}`}
                      title={t.remove}
                      onClick={() => {
                        setSegments(removedAt(segments, index));
                      }}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <div className="url-card-foot">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                setSegments([...segments, '']);
              }}
            >
              <Icon name="plus" size={16} />
              {p.add}
            </button>
            <label className="url-check">
              <input
                type="checkbox"
                checked={parts.trailingSlash}
                disabled={segments.length === 0}
                onChange={(event) => {
                  session.setParts({ trailingSlash: event.target.checked });
                }}
              />
              {p.trailing}
            </label>
          </div>
          <p className="url-hint">{p.hint}</p>
        </>
      )}
    </section>
  );
}

function FragmentCard({ session, parts, t }: PartProps): React.JSX.Element {
  const id = useId();
  return (
    <section className="url-card" aria-labelledby={`${id}-title`}>
      <div className="url-card-head">
        <h2 id={`${id}-title`}>{t.fragment.title}</h2>
      </div>
      <TextField
        label={t.fragment.label}
        value={parts.fragment}
        placeholder={t.fragment.placeholder}
        onChange={(fragment) => {
          session.setParts({ fragment });
        }}
      />
    </section>
  );
}
