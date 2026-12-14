import { decodeBase64Url } from './Base64Url';

/** Longest token read, in characters: far above any real one, short enough to stay quick. */
export const MAX_TOKEN_LENGTH = 1_000_000;

export type JwtPart = 'header' | 'payload' | 'signature';

/** Why a text cannot be read as a JWT. */
export type JwtProblem =
  | { readonly code: 'empty' }
  | { readonly code: 'too-long' }
  /** Not three parts separated by dots; `parts` says how many there were. */
  | { readonly code: 'not-jwt'; readonly parts: number }
  /** Five parts: an encrypted token (JWE), which only its recipient's key can open. */
  | { readonly code: 'encrypted' }
  | { readonly code: 'bad-base64'; readonly part: JwtPart }
  | { readonly code: 'bad-utf8'; readonly part: 'header' | 'payload' }
  | { readonly code: 'bad-json'; readonly part: 'header' }
  | { readonly code: 'not-object'; readonly part: 'header' };

export type JsonObject = Readonly<Record<string, unknown>>;

export interface DecodedJwt {
  /** The token as read: no spaces, no `Bearer ` prefix. */
  readonly token: string;
  readonly header: JsonObject;
  /** The header's JSON as written in the token. */
  readonly headerText: string;
  /** The payload's JSON object, or `undefined` when the payload is not a JSON object. */
  readonly payload: JsonObject | undefined;
  /** The payload as written in the token: JSON most of the time, any text otherwise. */
  readonly payloadText: string;
  readonly signature: Uint8Array;
  /** `header.payload`: what the signature signs. */
  readonly signingInput: string;
  /** The `alg` of the header, when it is a text. */
  readonly alg: string | undefined;
}

export type DecodeResult =
  | { readonly ok: true; readonly jwt: DecodedJwt }
  | { readonly ok: false; readonly problem: JwtProblem };

const UTF8 = new TextDecoder('utf-8', { fatal: true });

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(bytes: Uint8Array): string | undefined {
  try {
    return UTF8.decode(bytes);
  } catch {
    return undefined;
  }
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return undefined;
  }
}

/** The token alone: spaces and line breaks taken out, then a leading `Bearer ` or quotes. */
export function cleanToken(input: string): string {
  return input
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:authorization:\s*)?bearer\s+/i, '')
    .replace(/^["']|["']$/g, '')
    .replaceAll(' ', '');
}

/**
 * Reads a signed JWT (JWS compact form, RFC 7515 § 7.1): three base64url parts, a JSON
 * header, a payload, a signature. Nothing is checked here but the form; the signature is
 * the verifier's job, and times are the claims'.
 */
export function decodeJwt(input: string): DecodeResult {
  if (input.length > MAX_TOKEN_LENGTH) {
    return { ok: false, problem: { code: 'too-long' } };
  }
  const token = cleanToken(input);
  if (token === '') {
    return { ok: false, problem: { code: 'empty' } };
  }
  const parts = token.split('.');
  if (parts.length === 5) {
    return { ok: false, problem: { code: 'encrypted' } };
  }
  const [rawHeader, rawPayload, rawSignature] = parts;
  if (
    parts.length !== 3 ||
    rawHeader === undefined ||
    rawPayload === undefined ||
    rawSignature === undefined
  ) {
    return { ok: false, problem: { code: 'not-jwt', parts: parts.length } };
  }

  const headerBytes = decodeBase64Url(rawHeader);
  if (headerBytes === undefined || rawHeader === '') {
    return { ok: false, problem: { code: 'bad-base64', part: 'header' } };
  }
  const headerText = text(headerBytes);
  if (headerText === undefined) {
    return { ok: false, problem: { code: 'bad-utf8', part: 'header' } };
  }
  const header = parse(headerText);
  if (header === undefined) {
    return { ok: false, problem: { code: 'bad-json', part: 'header' } };
  }
  if (!isObject(header)) {
    return { ok: false, problem: { code: 'not-object', part: 'header' } };
  }

  const payloadBytes = decodeBase64Url(rawPayload);
  if (payloadBytes === undefined) {
    return { ok: false, problem: { code: 'bad-base64', part: 'payload' } };
  }
  const payloadText = text(payloadBytes);
  if (payloadText === undefined) {
    return { ok: false, problem: { code: 'bad-utf8', part: 'payload' } };
  }
  const payload = parse(payloadText);

  const signature = decodeBase64Url(rawSignature);
  if (signature === undefined) {
    return { ok: false, problem: { code: 'bad-base64', part: 'signature' } };
  }

  return {
    ok: true,
    jwt: {
      token,
      header,
      headerText,
      payload: isObject(payload) ? payload : undefined,
      payloadText,
      signature,
      signingInput: `${rawHeader}.${rawPayload}`,
      alg: typeof header['alg'] === 'string' ? header['alg'] : undefined,
    },
  };
}
