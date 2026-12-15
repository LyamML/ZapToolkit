import { toUnicodeHost } from './Host';
import { decodePercent, parseQuery, stringifyQuery, type QueryParam } from './Query';

/** The parts of an address, as plain data. */
export interface UrlData {
  /** The scheme, without its colon: `https`. */
  readonly protocol: string;
  /** Whether the scheme is followed by `//`: not for `mailto:` or `tel:`. */
  readonly hasAuthority: boolean;
  /** As written in the address: percent codes stay codes. */
  readonly username: string;
  readonly password: string;
  /** In letters, as people read it; the URL standard turns it into punycode when building. */
  readonly host: string;
  readonly port: string;
  /** The path between its slashes, as written (percent codes stay codes). */
  readonly segments: readonly string[];
  /** A path ending with a slash, which `segments` cannot show. */
  readonly trailingSlash: boolean;
  /** The whole path of an address with no site (`mailto:`); `segments` is then empty. */
  readonly opaquePath: string | undefined;
  readonly params: readonly QueryParam[];
  /** Without its `#`, as written. */
  readonly fragment: string;
}

export type BuildProblem = 'scheme' | 'host' | 'port' | 'invalid';

export type BuildResult =
  | {
      readonly ok: true;
      readonly href: string;
      /** The host the way the network sees it (punycode). */
      readonly asciiHost: string;
      /** The host the way people read it. */
      readonly unicodeHost: string;
    }
  | { readonly ok: false; readonly reason: BuildProblem };

export type ReadResult =
  | { readonly ok: true; readonly parts: UrlParts; readonly assumedScheme: boolean }
  | { readonly ok: false; readonly reason: 'empty' | 'several' | 'invalid' };

const SPECIAL_SCHEMES = ['http', 'https', 'ws', 'wss', 'ftp'];

/** Schemes that have no `//`, so a missing one is not mistaken for a site name. */
const OPAQUE_SCHEME = /^(?:mailto|tel|sms|data|javascript|blob|urn|about|news|magnet|geo|file):/i;

/** A path segment as people type it, written the way an address holds it. */
export function segmentOf(text: string): string {
  return text.replace(/[%/?#\\]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** A path segment as people read it. */
export function segmentText(raw: string): string {
  return decodePercent(raw);
}

/**
 * An address broken into parts that can each be edited, and built back. The WHATWG URL API
 * does the reading, the checking and the normalising; this keeps what it would lose, such as
 * how each query parameter was written.
 */
export class UrlParts implements UrlData {
  readonly protocol: string;
  readonly hasAuthority: boolean;
  readonly username: string;
  readonly password: string;
  readonly host: string;
  readonly port: string;
  readonly segments: readonly string[];
  readonly trailingSlash: boolean;
  readonly opaquePath: string | undefined;
  readonly params: readonly QueryParam[];
  readonly fragment: string;

  constructor(data: UrlData) {
    this.protocol = data.protocol;
    this.hasAuthority = data.hasAuthority;
    this.username = data.username;
    this.password = data.password;
    this.host = data.host;
    this.port = data.port;
    this.segments = data.segments;
    this.trailingSlash = data.trailingSlash;
    this.opaquePath = data.opaquePath;
    this.params = data.params;
    this.fragment = data.fragment;
  }

  /** The same address with some parts changed. */
  with(patch: Partial<UrlData>): UrlParts {
    return new UrlParts({
      protocol: this.protocol,
      hasAuthority: this.hasAuthority,
      username: this.username,
      password: this.password,
      host: this.host,
      port: this.port,
      segments: this.segments,
      trailingSlash: this.trailingSlash,
      opaquePath: this.opaquePath,
      params: this.params,
      fragment: this.fragment,
      ...patch,
    });
  }

  /** The address these parts make, or what keeps them from making one. */
  build(): BuildResult {
    if (!/^[A-Za-z][A-Za-z0-9+.-]*$/.test(this.protocol)) return { ok: false, reason: 'scheme' };
    if (!/^\d*$/.test(this.port) || Number(this.port) > 65535) {
      return { ok: false, reason: 'port' };
    }
    // Browsers differ on a space in a host (Chrome writes it %20): the standard refuses it.
    if (this.hasAuthority && /\s/.test(this.host)) return { ok: false, reason: 'host' };
    if (
      this.hasAuthority &&
      this.host === '' &&
      SPECIAL_SCHEMES.includes(this.protocol.toLowerCase())
    ) {
      return { ok: false, reason: 'host' };
    }
    const userinfo =
      this.username === ''
        ? ''
        : `${this.username}${this.password === '' ? '' : `:${this.password}`}@`;
    const authority = this.hasAuthority
      ? `//${userinfo}${this.host}${this.port === '' ? '' : `:${this.port}`}`
      : '';
    const path =
      this.opaquePath ??
      (this.segments.length === 0
        ? '/'
        : `/${this.segments.join('/')}${this.trailingSlash ? '/' : ''}`);
    const query = this.params.length === 0 ? '' : `?${stringifyQuery(this.params)}`;
    const fragment = this.fragment === '' ? '' : `#${this.fragment}`;
    try {
      const url = new URL(`${this.protocol}:${authority}${path}${query}${fragment}`);
      return {
        ok: true,
        href: url.href,
        asciiHost: url.hostname,
        unicodeHost: toUnicodeHost(url.hostname),
      };
    } catch {
      return { ok: false, reason: this.hasAuthority && !hostParses(this) ? 'host' : 'invalid' };
    }
  }
}

function hostParses(parts: UrlParts): boolean {
  try {
    new URL(`${parts.protocol}://${parts.host}`);
    return true;
  } catch {
    return false;
  }
}

function partsOf(url: URL): UrlParts {
  const hasAuthority = url.href.startsWith(`${url.protocol}//`);
  const opaque = !hasAuthority && !url.pathname.startsWith('/');
  let segments: string[] = [];
  let trailingSlash = false;
  if (!opaque && url.pathname !== '/') {
    segments = url.pathname.slice(1).split('/');
    if (segments.length > 1 && segments[segments.length - 1] === '') {
      segments.pop();
      trailingSlash = true;
    }
  }
  return new UrlParts({
    protocol: url.protocol.slice(0, -1),
    hasAuthority,
    username: url.username,
    password: url.password,
    host: toUnicodeHost(url.hostname),
    port: url.port,
    segments,
    trailingSlash,
    opaquePath: opaque ? url.pathname : undefined,
    params: parseQuery(url.search),
    fragment: url.hash.slice(1),
  });
}

/**
 * Reads an address. One without a scheme (`example.com/page`) is read as an https one, and
 * `assumedScheme` says so.
 */
export function readUrl(text: string): ReadResult {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  if (/[\r\n]/.test(trimmed)) return { ok: false, reason: 'several' };
  if (/^[/?#]/.test(trimmed)) return { ok: false, reason: 'invalid' };
  const assumedScheme = !trimmed.includes('://') && !OPAQUE_SCHEME.test(trimmed);
  // The standard refuses a space before the path; Chrome would write it %20 into the host.
  const authority = /^(?:[A-Za-z][A-Za-z0-9+.-]*:\/\/)?([^/?#]*)/.exec(trimmed)?.[1] ?? '';
  if (!OPAQUE_SCHEME.test(trimmed) && /\s/.test(authority)) return { ok: false, reason: 'invalid' };
  try {
    const url = new URL(assumedScheme ? `https://${trimmed}` : trimmed);
    return { ok: true, parts: partsOf(url), assumedScheme };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}
