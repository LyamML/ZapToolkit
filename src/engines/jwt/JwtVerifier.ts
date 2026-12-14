import { decodeBase64Url } from './Base64Url';
import type { DecodedJwt } from './JwtDecoder';

/** The families of algorithms, by the key they need. */
export type KeyKind = 'secret' | 'public';

interface AlgorithmSpec {
  readonly kind: KeyKind;
  readonly import: RsaHashedImportParams | EcKeyImportParams | HmacImportParams | Algorithm;
  readonly verify: Algorithm | RsaPssParams | EcdsaParams;
  /** Bytes a signature has, when the algorithm fixes it (HMAC, ECDSA, EdDSA). */
  readonly signatureLength?: number;
}

const hmac = (hash: string, length: number): AlgorithmSpec => ({
  kind: 'secret',
  import: { name: 'HMAC', hash },
  verify: { name: 'HMAC' },
  signatureLength: length,
});

const rsa = (hash: string): AlgorithmSpec => ({
  kind: 'public',
  import: { name: 'RSASSA-PKCS1-v1_5', hash },
  verify: { name: 'RSASSA-PKCS1-v1_5' },
});

const pss = (hash: string, saltLength: number): AlgorithmSpec => ({
  kind: 'public',
  import: { name: 'RSA-PSS', hash },
  verify: { name: 'RSA-PSS', saltLength },
});

const ecdsa = (namedCurve: string, hash: string, length: number): AlgorithmSpec => ({
  kind: 'public',
  import: { name: 'ECDSA', namedCurve },
  verify: { name: 'ECDSA', hash },
  signatureLength: length,
});

/** The JWS algorithms of RFC 7518 § 3 and RFC 8037, with what Web Crypto calls them. */
export const ALGORITHMS = {
  HS256: hmac('SHA-256', 32),
  HS384: hmac('SHA-384', 48),
  HS512: hmac('SHA-512', 64),
  RS256: rsa('SHA-256'),
  RS384: rsa('SHA-384'),
  RS512: rsa('SHA-512'),
  PS256: pss('SHA-256', 32),
  PS384: pss('SHA-384', 48),
  PS512: pss('SHA-512', 64),
  ES256: ecdsa('P-256', 'SHA-256', 64),
  ES384: ecdsa('P-384', 'SHA-384', 96),
  ES512: ecdsa('P-521', 'SHA-512', 132),
  EdDSA: {
    kind: 'public',
    import: { name: 'Ed25519' },
    verify: { name: 'Ed25519' },
    signatureLength: 64,
  },
  Ed25519: {
    kind: 'public',
    import: { name: 'Ed25519' },
    verify: { name: 'Ed25519' },
    signatureLength: 64,
  },
} as const satisfies Readonly<Record<string, AlgorithmSpec>>;

export type JwsAlgorithm = keyof typeof ALGORITHMS;

export function isJwsAlgorithm(alg: string | undefined): alg is JwsAlgorithm {
  return alg !== undefined && Object.hasOwn(ALGORITHMS, alg);
}

/** The key an algorithm needs, or `undefined` for `none` and unknown ones. */
export function keyKindOf(alg: string | undefined): KeyKind | undefined {
  return isJwsAlgorithm(alg) ? ALGORITHMS[alg].kind : undefined;
}

/** How a secret is written: as text (UTF-8), or in base64url as some servers keep it. */
export type SecretEncoding = 'text' | 'base64url';

export type VerifyResult =
  | { readonly status: 'valid' }
  | { readonly status: 'invalid' }
  /** `alg: none`: the token says it has no signature, so there is nothing to check. */
  | { readonly status: 'unsigned' }
  | { readonly status: 'unsupported'; readonly alg: string | undefined }
  | { readonly status: 'no-key' }
  /** The key could not be read: not PEM, not a JWK, or not for this algorithm. */
  | { readonly status: 'bad-key' }
  /** A base64url secret that is not base64url. */
  | { readonly status: 'bad-secret' };

const PEM = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/;

type PublicKeyData =
  | { readonly format: 'jwk'; readonly key: JsonWebKey }
  | { readonly format: 'spki'; readonly key: Uint8Array<ArrayBuffer> };

/** A public key written as a JWK (JSON), a JWK set of one key, or a PEM « PUBLIC KEY ». */
export function readPublicKey(text: string, kid?: string): PublicKeyData | undefined {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    let json: unknown;
    try {
      json = JSON.parse(trimmed);
    } catch {
      return undefined;
    }
    if (typeof json !== 'object' || json === null) return undefined;
    const set = (json as { keys?: unknown }).keys;
    if (Array.isArray(set)) {
      const keys = set.filter((key): key is JsonWebKey => typeof key === 'object' && key !== null);
      const chosen =
        keys.find((key) => kid !== undefined && (key as { kid?: unknown }).kid === kid) ??
        (keys.length === 1 ? keys[0] : undefined);
      return chosen === undefined ? undefined : { format: 'jwk', key: chosen };
    }
    return { format: 'jwk', key: json };
  }
  const match = PEM.exec(trimmed);
  if (match === null || match[1] !== 'PUBLIC KEY') return undefined;
  const bytes = decodeBase64Url((match[2] ?? '').replace(/\s+/g, ''));
  return bytes === undefined ? undefined : { format: 'spki', key: new Uint8Array(bytes) };
}

function secretBytes(
  secret: string,
  encoding: SecretEncoding,
): Uint8Array<ArrayBuffer> | undefined {
  if (encoding === 'text') return new TextEncoder().encode(secret);
  const bytes = decodeBase64Url(secret.trim());
  return bytes === undefined ? undefined : new Uint8Array(bytes);
}

/**
 * Checks a JWT's signature with Web Crypto: a secret for HS256–HS512, a public key (PEM or
 * JWK) for RS, PS, ES and EdDSA. The algorithm is the header's: a key of another kind is
 * refused, never tried under another algorithm (RFC 8725 § 3.1).
 */
export class JwtVerifier {
  readonly #subtle: SubtleCrypto;

  constructor(subtle: SubtleCrypto) {
    this.#subtle = subtle;
  }

  async verify(
    jwt: DecodedJwt,
    key: string,
    secretEncoding: SecretEncoding = 'text',
  ): Promise<VerifyResult> {
    const { alg } = jwt;
    if (alg === 'none') return { status: 'unsigned' };
    if (!isJwsAlgorithm(alg)) return { status: 'unsupported', alg };
    const spec: AlgorithmSpec = ALGORITHMS[alg];
    if (key === '' || (spec.kind === 'public' && key.trim() === '')) return { status: 'no-key' };

    let cryptoKey: CryptoKey;
    try {
      if (spec.kind === 'secret') {
        const bytes = secretBytes(key, secretEncoding);
        if (bytes === undefined) return { status: 'bad-secret' };
        cryptoKey = await this.#subtle.importKey('raw', bytes, spec.import, false, ['verify']);
      } else {
        const kid = typeof jwt.header['kid'] === 'string' ? jwt.header['kid'] : undefined;
        const data = readPublicKey(key, kid);
        if (data === undefined) return { status: 'bad-key' };
        cryptoKey =
          data.format === 'jwk'
            ? await this.#subtle.importKey(
                'jwk',
                { ...publicPart(data.key), key_ops: ['verify'], ext: true },
                spec.import,
                false,
                ['verify'],
              )
            : await this.#subtle.importKey('spki', data.key, spec.import, false, ['verify']);
      }
    } catch {
      return { status: 'bad-key' };
    }

    if (spec.signatureLength !== undefined && jwt.signature.length !== spec.signatureLength) {
      return { status: 'invalid' };
    }
    try {
      const valid = await this.#subtle.verify(
        spec.verify,
        cryptoKey,
        new Uint8Array(jwt.signature),
        new TextEncoder().encode(jwt.signingInput),
      );
      return { status: valid ? 'valid' : 'invalid' };
    } catch {
      return { status: 'invalid' };
    }
  }
}

/** The public part of a JWK: a private key pasted by mistake still checks the signature. */
function publicPart(jwk: JsonWebKey): JsonWebKey {
  const PRIVATE = new Set(['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth', 'k']);
  return Object.fromEntries(Object.entries(jwk).filter(([name]) => !PRIVATE.has(name)));
}
