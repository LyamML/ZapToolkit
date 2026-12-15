export const STATUS_CLASSES = [1, 2, 3, 4, 5] as const;
/** The first digit of a code: 1 informational, 2 success, 3 redirection, 4 client, 5 server. */
export type StatusClass = (typeof STATUS_CLASSES)[number];

/** A text in both languages of the site. */
export interface Bilingual<T = string> {
  readonly en: T;
  readonly fr: T;
}

/**
 * `standard`: registered with IANA and in use. `deprecated`: registered but to be avoided.
 * `unofficial`: not in the registry, but common enough (a server, a framework) to be met.
 */
export type StatusKind = 'standard' | 'deprecated' | 'unofficial';

export interface HttpStatus {
  readonly code: number;
  /** The official reason phrase, or the one its inventor gave for an unofficial code. */
  readonly phrase: string;
  readonly kind: StatusKind;
  /** Who invented an unofficial code ("nginx", "Cloudflare"); absent for a registered one. */
  readonly origin?: string;
  /** Where the code is defined ("RFC 9110 §15.5.5"); absent for an unofficial code. */
  readonly rfc?: string;
  /** True when a cache may store the response with no explicit freshness (RFC 9110 §15.1). */
  readonly cacheable: boolean;
  /** What it means, in plain words. */
  readonly summary: Bilingual;
  /** When to answer it, and how it differs from its neighbours. */
  readonly whenToUse: Bilingual;
  /** Codes people mix it up with; each one exists in the catalogue. */
  readonly related: readonly number[];
  /** Other words people search it by. */
  readonly keywords: Bilingual<readonly string[]>;
}

export function classOf(code: number): StatusClass {
  return Math.floor(code / 100) as StatusClass;
}

/** The text to copy for a code: "404 Not Found". */
export function statusLine(status: Pick<HttpStatus, 'code' | 'phrase'>): string {
  return `${String(status.code)} ${status.phrase}`;
}
