import { segmentText, readUrl } from './UrlParts';

export type GitHubKind =
  'repo' | 'tree' | 'blob' | 'issue' | 'pull' | 'commit' | 'release' | 'other';

export interface GitHubInfo {
  readonly kind: GitHubKind;
  readonly owner: string;
  readonly repo: string;
  /** Branch, tag or commit; the first segment after `tree/` or `blob/` (a branch named with a slash cannot be told from the path). */
  readonly ref?: string;
  /** The path of a folder or a file, as people read it. */
  readonly path?: string;
  /** Of an issue or a pull request. */
  readonly number?: number;
  /** Lines picked in a file (`#L10-L20`). */
  readonly lines?: { readonly start: number; readonly end: number };
  readonly repoUrl: string;
  readonly cloneHttps: string;
  readonly cloneSsh: string;
  /** The GitHub CLI command that clones it. */
  readonly cli: string;
  readonly apiUrl: string;
  readonly zipUrl: string;
  /** The raw content of a file, for a file. */
  readonly rawUrl?: string;
  /** The page itself, written the canonical way. */
  readonly pageUrl: string;
}

export type GitHubResult =
  | { readonly ok: true; readonly info: GitHubInfo }
  | { readonly ok: false; readonly reason: 'empty' | 'invalid' | 'not-github' | 'no-repo' };

/** First segments of github.com that are pages of the site, not accounts. */
const RESERVED = new Set([
  'settings',
  'orgs',
  'organizations',
  'marketplace',
  'features',
  'topics',
  'explore',
  'notifications',
  'pulls',
  'issues',
  'sponsors',
  'login',
  'join',
  'about',
  'pricing',
  'enterprise',
  'collections',
  'trending',
  'codespaces',
  'apps',
  'new',
  'search',
  'security',
  'stars',
  'users',
  'sessions',
  'site',
  'readme',
  'contact',
  'events',
  'resources',
  'solutions',
]);

const SSH = /^(?:ssh:\/\/)?git@github\.com[:/]([^/\s]+)\/([^\s]+?)(?:\.git)?\/?$/i;

const SITE = 'https://github.com';

function parseLines(fragment: string): GitHubInfo['lines'] {
  const match = /^L(\d+)(?:C\d+)?(?:-L(\d+)(?:C\d+)?)?$/.exec(fragment);
  if (match?.[1] === undefined) return undefined;
  const start = Number(match[1]);
  return { start, end: match[2] === undefined ? start : Number(match[2]) };
}

interface Located {
  readonly owner: string;
  readonly repo: string;
  /** What follows the repository, as written in the address. */
  readonly rest: readonly string[];
  readonly raw: boolean;
  readonly fragment: string;
}

function locate(text: string): Located | 'empty' | 'invalid' | 'not-github' {
  const ssh = SSH.exec(text);
  if (ssh?.[1] !== undefined && ssh[2] !== undefined) {
    return { owner: ssh[1], repo: ssh[2], rest: [], raw: false, fragment: '' };
  }
  const read = readUrl(text);
  if (!read.ok) return read.reason === 'empty' ? 'empty' : 'invalid';
  const { host, segments, fragment } = read.parts;
  const onRawHost = host === 'raw.githubusercontent.com';
  if (host !== 'github.com' && host !== 'www.github.com' && !onRawHost) return 'not-github';
  const [owner = '', repoPart = '', ...rest] = segments;
  return {
    owner: segmentText(owner),
    repo: segmentText(repoPart).replace(/\.git$/, ''),
    rest,
    raw: onRawHost,
    fragment,
  };
}

function validAccount(owner: string, repo: string): boolean {
  return (
    /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) &&
    !RESERVED.has(owner.toLowerCase()) &&
    /^[A-Za-z0-9._-]{1,100}$/.test(repo) &&
    repo !== '.' &&
    repo !== '..'
  );
}

/** What a GitHub address says: whose repository, which branch and path, and where to get it. */
export function readGitHubUrl(text: string): GitHubResult {
  const trimmed = text.trim();
  const located = locate(trimmed);
  if (typeof located === 'string') return { ok: false, reason: located };
  const { owner, repo, rest, raw, fragment } = located;
  if (!validAccount(owner, repo)) return { ok: false, reason: 'no-repo' };

  const repoUrl = `${SITE}/${owner}/${repo}`;
  let kind: GitHubKind = 'repo';
  let refRaw: string | undefined;
  let pathRaw: readonly string[] = [];
  let number: number | undefined;
  const [section = '', first, ...others] = rest;
  if (raw) {
    // raw.githubusercontent.com/owner/repo/ref/path: the part after the repository starts at the ref.
    const [refSegment, ...pathSegments] = [section, first, ...others].filter(
      (segment): segment is string => segment !== undefined && segment !== '',
    );
    if (refSegment !== undefined && pathSegments.length > 0) {
      kind = 'blob';
      refRaw = refSegment;
      pathRaw = pathSegments;
    }
  } else if (
    (section === 'tree' || section === 'blob' || section === 'raw') &&
    first !== undefined
  ) {
    kind = section === 'tree' ? 'tree' : 'blob';
    refRaw = first;
    pathRaw = others.filter((segment, index) => segment !== '' || index < others.length - 1);
    if (kind === 'blob' && pathRaw.length === 0) kind = 'tree';
  } else if ((section === 'issues' || section === 'pull') && /^\d+$/.test(first ?? '')) {
    kind = section === 'pull' ? 'pull' : 'issue';
    number = Number(first);
  } else if (section === 'commit' && first !== undefined && first !== '') {
    kind = 'commit';
    refRaw = first;
  } else if (section === 'releases' && first === 'tag' && others[0] !== undefined) {
    kind = 'release';
    refRaw = others[0];
  } else if (section !== '') {
    kind = 'other';
  }

  const path = pathRaw.length === 0 ? undefined : segmentText(pathRaw.join('/'));
  const ref = refRaw === undefined ? undefined : segmentText(refRaw);
  const lines = kind === 'blob' ? parseLines(fragment) : undefined;
  const pathPart = pathRaw.length === 0 ? '' : `/${pathRaw.join('/')}`;
  const pageUrl = ((): string => {
    switch (kind) {
      case 'tree':
      case 'blob':
        return `${repoUrl}/${kind}/${refRaw ?? ''}${pathPart}${lines === undefined ? '' : `#${fragment}`}`;
      case 'issue':
        return `${repoUrl}/issues/${String(number)}`;
      case 'pull':
        return `${repoUrl}/pull/${String(number)}`;
      case 'commit':
        return `${repoUrl}/commit/${refRaw ?? ''}`;
      case 'release':
        return `${repoUrl}/releases/tag/${refRaw ?? ''}`;
      case 'other':
        return `${repoUrl}/${rest.join('/')}`;
      case 'repo':
        return repoUrl;
    }
  })();

  const info: GitHubInfo = {
    kind,
    owner,
    repo,
    ...(ref === undefined ? {} : { ref }),
    ...(path === undefined ? {} : { path }),
    ...(number === undefined ? {} : { number }),
    ...(lines === undefined ? {} : { lines }),
    repoUrl,
    cloneHttps: `${repoUrl}.git`,
    cloneSsh: `git@github.com:${owner}/${repo}.git`,
    cli: `gh repo clone ${owner}/${repo}`,
    apiUrl: `https://api.github.com/repos/${owner}/${repo}`,
    zipUrl: `${repoUrl}/archive/${kind === 'issue' || kind === 'pull' || kind === 'other' ? 'HEAD' : (refRaw ?? 'HEAD')}.zip`,
    ...(kind === 'blob'
      ? { rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${refRaw ?? ''}${pathPart}` }
      : {}),
    pageUrl,
  };
  return { ok: true, info };
}
