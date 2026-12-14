import type { JsonObject } from './JwtDecoder';

/** The registered claims of RFC 7519 § 4.1, in the order the tool lists them. */
export const REGISTERED_CLAIMS = ['iss', 'sub', 'aud', 'exp', 'nbf', 'iat', 'jti'] as const;

export type RegisteredClaim = (typeof REGISTERED_CLAIMS)[number];

/** Claims that hold a time, in seconds since 1970 (« NumericDate »). */
export const TIME_CLAIMS = ['exp', 'nbf', 'iat', 'auth_time', 'updated_at'] as const;

export type TimeClaim = (typeof TIME_CLAIMS)[number];

/** Where the token stands in time, as its `exp` and `nbf` say. */
export type TimeStatus =
  /** `exp` is past. */
  | { readonly state: 'expired'; readonly since: number }
  /** `nbf` is still to come. */
  | { readonly state: 'not-yet'; readonly from: number }
  /** Within `nbf` and `exp`; `until` is `exp`, or `undefined` when there is none. */
  | { readonly state: 'valid'; readonly until: number | undefined }
  /** `exp` or `nbf` is there, but not a number. */
  | { readonly state: 'unreadable'; readonly claim: 'exp' | 'nbf' };

/** A claim's value as a time in milliseconds, or `undefined` when it is not a number. */
export function timeOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value * 1000 : undefined;
}

/**
 * Whether the token is expired, not valid yet, or valid now (RFC 7519 § 4.1.4 and § 4.1.5).
 * `leeway` is the clock difference allowed, in seconds; none by default, as the tool shows
 * the token's own times rather than a server's tolerance.
 */
export function timeStatus(payload: JsonObject, now: number, leeway = 0): TimeStatus {
  const has = (claim: string): boolean => Object.hasOwn(payload, claim);
  const exp = timeOf(payload['exp']);
  const nbf = timeOf(payload['nbf']);
  if (has('exp') && exp === undefined) return { state: 'unreadable', claim: 'exp' };
  if (has('nbf') && nbf === undefined) return { state: 'unreadable', claim: 'nbf' };
  if (exp !== undefined && now >= exp + leeway * 1000) return { state: 'expired', since: exp };
  if (nbf !== undefined && now < nbf - leeway * 1000) return { state: 'not-yet', from: nbf };
  return { state: 'valid', until: exp };
}

/** The audiences of `aud`: one text or a list of them (RFC 7519 § 4.1.3). */
export function audiencesOf(payload: JsonObject): readonly string[] {
  const aud = payload['aud'];
  if (typeof aud === 'string') return [aud];
  if (Array.isArray(aud)) return aud.filter((item): item is string => typeof item === 'string');
  return [];
}

/** How long the token lives, from `iat` (or `nbf`) to `exp`, in milliseconds. */
export function lifetimeOf(payload: JsonObject): number | undefined {
  const exp = timeOf(payload['exp']);
  const start = timeOf(payload['iat']) ?? timeOf(payload['nbf']);
  return exp !== undefined && start !== undefined && exp >= start ? exp - start : undefined;
}

export function isTimeClaim(name: string): name is TimeClaim {
  return (TIME_CLAIMS as readonly string[]).includes(name);
}
