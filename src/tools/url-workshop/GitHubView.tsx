import { useId } from 'react';

import type { GitHubInfo } from '../../engines/url/GitHubUrl';
import { Icon } from '../../ui/icons';
import { CopyButton } from './CopyButton';
import type { Texts } from './texts';
import type { Copier } from './useCopier';
import type { UrlWorkshopSession, UrlWorkshopState } from './UrlWorkshopSession';

interface GitHubViewProps {
  readonly session: UrlWorkshopSession;
  readonly state: UrlWorkshopState;
  readonly t: Texts;
  readonly copier: Copier;
}

interface Row {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

function linksOf(info: GitHubInfo, t: Texts['github']['links']): Row[] {
  const rows: Row[] = [
    { key: 'page', label: t.page, value: info.pageUrl },
    { key: 'repo', label: t.repo, value: info.repoUrl },
  ];
  if (info.rawUrl !== undefined) rows.push({ key: 'raw', label: t.raw, value: info.rawUrl });
  rows.push(
    { key: 'https', label: t.cloneHttps, value: info.cloneHttps },
    { key: 'ssh', label: t.cloneSsh, value: info.cloneSsh },
    { key: 'cli', label: t.cli, value: info.cli },
    { key: 'zip', label: t.zip, value: info.zipUrl },
    { key: 'api', label: t.api, value: info.apiUrl },
  );
  // The page and the repository are the same address for a repository.
  return info.pageUrl === info.repoUrl ? rows.filter((row) => row.key !== 'repo') : rows;
}

/** A GitHub address read: whose repository, which branch and path, and every way to get it. */
export function GitHubView({ session, state, t, copier }: GitHubViewProps): React.JSX.Element {
  const id = useId();
  const g = t.github;
  const { githubResult: result } = state;
  const details: Row[] = [];
  if (result.ok) {
    const { info } = result;
    details.push(
      { key: 'owner', label: g.details.owner, value: info.owner },
      { key: 'repo', label: g.details.repo, value: info.repo },
    );
    if (info.ref !== undefined) details.push({ key: 'ref', label: g.details.ref, value: info.ref });
    if (info.path !== undefined)
      details.push({ key: 'path', label: g.details.path, value: info.path });
    if (info.number !== undefined) {
      details.push({ key: 'number', label: g.details.number, value: `#${String(info.number)}` });
    }
    if (info.lines !== undefined) {
      details.push({
        key: 'lines',
        label: g.details.lines,
        value: g.lines(info.lines.start, info.lines.end),
      });
    }
  }
  return (
    <>
      <section className="url-card url-input" aria-label={g.input}>
        <div className="url-card-head">
          <h2>
            <label htmlFor={`${id}-input`}>{g.input}</label>
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={state.github === ''}
            onClick={() => {
              session.clear();
              document.getElementById(`${id}-input`)?.focus();
            }}
          >
            <Icon name="eraser" size={16} />
            {t.clear}
          </button>
        </div>
        <textarea
          id={`${id}-input`}
          className="url-field url-address"
          rows={2}
          value={state.github}
          placeholder={g.placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-describedby={`${id}-state`}
          aria-invalid={!result.ok && result.reason !== 'empty'}
          onChange={(event) => {
            session.setGithub(event.target.value);
          }}
        />
        <p id={`${id}-state`} className="url-hint">
          {g.hint}
        </p>
        <p
          className={`url-state${!result.ok && result.reason !== 'empty' ? ' is-bad' : ''}`}
          role="status"
        >
          {!result.ok && result.reason !== 'empty' && (
            <>
              <Icon name="alert" size={18} />
              {g.problems[result.reason]}
            </>
          )}
        </p>
      </section>

      {result.ok && (
        <>
          <section className="url-card" aria-labelledby={`${id}-read`}>
            <div className="url-card-head">
              <h2 id={`${id}-read`}>{g.kinds[result.info.kind]}</h2>
            </div>
            <dl className="url-facts">
              {details.map((row) => (
                <div key={row.key}>
                  <dt>{row.label}</dt>
                  <dd>
                    <code>{row.value}</code>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="url-card" aria-labelledby={`${id}-links`}>
            <div className="url-card-head">
              <h2 id={`${id}-links`}>{g.links.title}</h2>
            </div>
            <ul className="url-rows">
              {linksOf(result.info, g.links).map((row) => (
                <li key={row.key}>
                  <div className="url-row-head">
                    <strong>{row.label}</strong>
                    <CopyButton
                      copier={copier}
                      id={row.key}
                      text={row.value}
                      name={row.label}
                      label={t.copy}
                      copiedLabel={t.copied}
                      accessibleName={g.copyOf(row.label)}
                    />
                  </div>
                  <code className="url-value">{row.value}</code>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {!result.ok && result.reason === 'empty' && (
        <p className="url-hint url-empty">{g.problems.empty}</p>
      )}
    </>
  );
}
