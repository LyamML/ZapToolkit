import { HiddenCharacters } from './HiddenCharacters';
import { Punycode } from './Punycode';

/** Why a link read from a QR code deserves a second look. Listed in this order. */
export type UrlWarning =
  | 'not-web'
  | 'malformed'
  | 'not-https'
  | 'non-ascii-host'
  | 'credentials'
  | 'ip-host'
  | 'too-long'
  | 'hidden-characters';

const WARNING_ORDER: readonly UrlWarning[] = [
  'not-web',
  'malformed',
  'not-https',
  'non-ascii-host',
  'credentials',
  'ip-host',
  'too-long',
  'hidden-characters',
];

export interface UrlReport {
  readonly raw: string;
  /** Lower-case scheme, without the colon (`https`, `javascript`…). */
  readonly scheme: string;
  /** Host as people read it (Unicode); empty when there is none. */
  readonly host: string;
  /** Host as the browser will contact it (Punycode for non-Latin names). */
  readonly asciiHost: string;
  /** Only `http:` and `https:` links that parse are ever opened. */
  readonly linkable: boolean;
  /** Normalised address to put in `href`, for a linkable link only. */
  readonly href: string | undefined;
  readonly warnings: readonly UrlWarning[];
}

const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
/** What the WHATWG URL parser strips before reading: C0 controls and spaces. */
// eslint-disable-next-line no-control-regex -- mirrors what the URL parser strips
const LEADING_STRIPPED = /^[\u0000- ]+/;
const WEB_SCHEMES = new Set(['http', 'https']);
/** Schemes read as links even when the text has spaces, so they are never shown as harmless text. */
const KNOWN_SCHEMES = new Set([
  'about',
  'blob',
  'chrome',
  'data',
  'file',
  'filesystem',
  'ftp',
  'intent',
  'javascript',
  'vbscript',
  'ws',
  'wss',
]);
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const MAX_LENGTH = 2000;

/**
 * Looks at a link read from a QR code before anyone opens it: a QR code is hostile input,
 * nobody sees the address before it is read. Relies on the standard URL parser (WHATWG).
 */
export class UrlInspector {
  /**
   * True when a text starts with a scheme and reads as a link: `http(s)`, `scheme://`,
   * a known scheme, or any scheme in a text without spaces. `Note: …` stays text.
   */
  static isUrlLike(text: string): boolean {
    const trimmed = text.replace(LEADING_STRIPPED, '');
    const match = SCHEME.exec(trimmed);
    if (match === null) {
      return false;
    }
    const scheme = (match[1] ?? '').toLowerCase();
    return (
      WEB_SCHEMES.has(scheme) ||
      KNOWN_SCHEMES.has(scheme) ||
      trimmed.startsWith('//', match[0].length) ||
      !/\s/.test(trimmed.trim())
    );
  }

  inspect(raw: string): UrlReport {
    const warnings = new Set<UrlWarning>();
    if (raw.length > MAX_LENGTH) {
      warnings.add('too-long');
    }
    // The parser silently drops tabs and line breaks: they are suspicious in a link.
    if (HiddenCharacters.contains(raw) || /[\t\n\r]/.test(raw)) {
      warnings.add('hidden-characters');
    }
    const url = UrlInspector.parse(raw);
    const scheme = url?.protocol.slice(0, -1) ?? UrlInspector.schemeOf(raw);
    const web = WEB_SCHEMES.has(scheme);
    if (!web) {
      warnings.add('not-web');
    } else if (url === undefined) {
      warnings.add('malformed');
    }
    const asciiHost = url?.hostname ?? '';
    if (web && url !== undefined) {
      UrlInspector.webWarnings(url, warnings);
    }
    const linkable = web && url !== undefined;
    return {
      raw,
      scheme,
      host: Punycode.toUnicodeHost(asciiHost),
      asciiHost,
      linkable,
      href: linkable ? url.href : undefined,
      warnings: WARNING_ORDER.filter((warning) => warnings.has(warning)),
    };
  }

  private static webWarnings(url: URL, warnings: Set<UrlWarning>): void {
    if (url.protocol === 'http:') {
      warnings.add('not-https');
    }
    if (Punycode.hasAceLabel(url.hostname)) {
      warnings.add('non-ascii-host');
    }
    if (url.username !== '' || url.password !== '') {
      warnings.add('credentials');
    }
    // The parser has already turned `0x7f.1` or `3232235777` into dotted decimal.
    if (url.hostname.startsWith('[') || IPV4.test(url.hostname)) {
      warnings.add('ip-host');
    }
  }

  private static parse(raw: string): URL | undefined {
    try {
      return new URL(raw);
    } catch (error) {
      if (error instanceof TypeError) {
        return undefined;
      }
      throw error;
    }
  }

  private static schemeOf(raw: string): string {
    return (SCHEME.exec(raw.replace(LEADING_STRIPPED, ''))?.[1] ?? '').toLowerCase();
  }
}
