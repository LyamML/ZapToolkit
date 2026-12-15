import { readGitHubUrl, type GitHubInfo } from './GitHubUrl';

function info(text: string): GitHubInfo {
  const result = readGitHubUrl(text);
  if (!result.ok) throw new Error(`not read: ${text} (${result.reason})`);
  return result.info;
}

describe('readGitHubUrl', () => {
  it('reads a repository and gives every way to get it', () => {
    expect(info('https://github.com/facebook/react')).toEqual({
      kind: 'repo',
      owner: 'facebook',
      repo: 'react',
      repoUrl: 'https://github.com/facebook/react',
      cloneHttps: 'https://github.com/facebook/react.git',
      cloneSsh: 'git@github.com:facebook/react.git',
      cli: 'gh repo clone facebook/react',
      apiUrl: 'https://api.github.com/repos/facebook/react',
      zipUrl: 'https://github.com/facebook/react/archive/HEAD.zip',
      pageUrl: 'https://github.com/facebook/react',
    });
  });

  it('reads a folder: branch and path', () => {
    const i = info('https://github.com/facebook/react/tree/main/packages/react-dom');
    expect(i).toMatchObject({
      kind: 'tree',
      ref: 'main',
      path: 'packages/react-dom',
      zipUrl: 'https://github.com/facebook/react/archive/main.zip',
      pageUrl: 'https://github.com/facebook/react/tree/main/packages/react-dom',
    });
    expect(i.rawUrl).toBeUndefined();
  });

  it('reads a file, its lines, and gives the raw address', () => {
    const i = info('https://github.com/facebook/react/blob/v18.2.0/package.json#L10-L20');
    expect(i).toMatchObject({
      kind: 'blob',
      ref: 'v18.2.0',
      path: 'package.json',
      lines: { start: 10, end: 20 },
      rawUrl: 'https://raw.githubusercontent.com/facebook/react/v18.2.0/package.json',
      pageUrl: 'https://github.com/facebook/react/blob/v18.2.0/package.json#L10-L20',
    });
  });

  it('reads one line, with or without a column', () => {
    expect(info('https://github.com/o/r/blob/main/a.ts#L7').lines).toEqual({ start: 7, end: 7 });
    expect(info('https://github.com/o/r/blob/main/a.ts#L7C3-L9C1').lines).toEqual({
      start: 7,
      end: 9,
    });
    expect(info('https://github.com/o/r/blob/main/a.ts#readme').lines).toBeUndefined();
  });

  it('keeps the spaces and letters of a path readable, the raw address encoded', () => {
    const i = info('https://github.com/o/r/blob/main/my%20docs/caf%C3%A9.md');
    expect(i.path).toBe('my docs/café.md');
    expect(i.rawUrl).toBe('https://raw.githubusercontent.com/o/r/main/my%20docs/caf%C3%A9.md');
  });

  it('reads issues, pull requests, commits and releases', () => {
    expect(info('https://github.com/o/r/issues/123')).toMatchObject({ kind: 'issue', number: 123 });
    expect(info('https://github.com/o/r/pull/45/files')).toMatchObject({
      kind: 'pull',
      number: 45,
    });
    expect(info('https://github.com/o/r/commit/0a1b2c3d')).toMatchObject({
      kind: 'commit',
      ref: '0a1b2c3d',
      zipUrl: 'https://github.com/o/r/archive/0a1b2c3d.zip',
    });
    expect(info('https://github.com/o/r/releases/tag/v1.2.0')).toMatchObject({
      kind: 'release',
      ref: 'v1.2.0',
    });
  });

  it('leaves other pages as they are', () => {
    expect(info('https://github.com/o/r/actions/workflows/ci.yml')).toMatchObject({
      kind: 'other',
      owner: 'o',
      repo: 'r',
    });
  });

  it('reads the address of a raw file', () => {
    expect(info('https://raw.githubusercontent.com/o/r/main/src/a.js')).toMatchObject({
      kind: 'blob',
      owner: 'o',
      repo: 'r',
      ref: 'main',
      path: 'src/a.js',
      pageUrl: 'https://github.com/o/r/blob/main/src/a.js',
    });
    expect(info('https://github.com/o/r/raw/main/src/a.js')).toMatchObject({
      kind: 'blob',
      path: 'src/a.js',
    });
  });

  it('reads the clone addresses', () => {
    expect(info('https://github.com/o/r.git')).toMatchObject({ repo: 'r', kind: 'repo' });
    expect(info('git@github.com:o/r.git')).toMatchObject({ owner: 'o', repo: 'r', kind: 'repo' });
    expect(info('ssh://git@github.com/o/r.git')).toMatchObject({ owner: 'o', repo: 'r' });
    expect(info('git@github.com:o/r')).toMatchObject({ repo: 'r' });
  });

  it('accepts an address without a scheme, a www, or a trailing slash', () => {
    expect(info('github.com/o/r/')).toMatchObject({ owner: 'o', repo: 'r' });
    expect(info('https://www.github.com/o/r')).toMatchObject({ owner: 'o', repo: 'r' });
  });

  it('keeps a repository name with dots, dashes and underscores', () => {
    expect(info('https://github.com/vercel/next.js')).toMatchObject({ repo: 'next.js' });
    expect(info('https://github.com/a-b/c_d-e.f.git')).toMatchObject({ repo: 'c_d-e.f' });
  });

  it('says why it is not a repository address', () => {
    expect(readGitHubUrl('')).toEqual({ ok: false, reason: 'empty' });
    expect(readGitHubUrl('https://example.com/o/r')).toEqual({ ok: false, reason: 'not-github' });
    expect(readGitHubUrl('hello there')).toEqual({ ok: false, reason: 'invalid' });
    expect(readGitHubUrl('https://github.com/o')).toEqual({ ok: false, reason: 'no-repo' });
    expect(readGitHubUrl('https://github.com')).toEqual({ ok: false, reason: 'no-repo' });
    expect(readGitHubUrl('https://github.com/settings/profile')).toEqual({
      ok: false,
      reason: 'no-repo',
    });
    expect(readGitHubUrl('https://github.com/-bad-/r')).toEqual({ ok: false, reason: 'no-repo' });
    expect(readGitHubUrl('https://gist.github.com/o/abc')).toEqual({
      ok: false,
      reason: 'not-github',
    });
  });
});
