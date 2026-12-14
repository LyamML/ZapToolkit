import { decodeBase64Url, encodeBase64Url } from './Base64Url';
import { audiencesOf, lifetimeOf, timeOf, timeStatus } from './JwtClaims';
import { cleanToken, decodeJwt, MAX_TOKEN_LENGTH, type DecodedJwt } from './JwtDecoder';
import {
  ALGORITHMS,
  JwtVerifier,
  keyKindOf,
  readPublicKey,
  type JwsAlgorithm,
} from './JwtVerifier';

const subtle = globalThis.crypto.subtle;
const verifier = new JwtVerifier(subtle);

/** The example token of jwt.io, signed with HS256 and the secret « your-256-bit-secret ». */
const JWT_IO =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

const utf8 = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);
const part = (value: unknown): string => encodeBase64Url(utf8(JSON.stringify(value)));

function decoded(token: string): DecodedJwt {
  const result = decodeJwt(token);
  if (!result.ok) throw new Error(result.problem.code);
  return result.jwt;
}

/** A token signed with Web Crypto, as a server would make it. */
async function signed(
  alg: JwsAlgorithm,
  key: CryptoKey,
  payload: Record<string, unknown> = { sub: 'zap' },
  header: Record<string, unknown> = {},
): Promise<string> {
  const input = `${part({ alg, typ: 'JWT', ...header })}.${part(payload)}`;
  const signature = await subtle.sign(ALGORITHMS[alg].verify, key, utf8(input));
  return `${input}.${encodeBase64Url(new Uint8Array(signature))}`;
}

async function pemOf(key: CryptoKey): Promise<string> {
  const spki = new Uint8Array(await subtle.exportKey('spki', key));
  const base64 = encodeBase64Url(spki).replaceAll('-', '+').replaceAll('_', '/');
  const lines = base64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join('\n')}\n-----END PUBLIC KEY-----\n`;
}

describe('base64url', () => {
  it('round-trips every length, without padding', () => {
    for (let length = 0; length < 40; length++) {
      const bytes = Uint8Array.from({ length }, (_, i) => (i * 37 + length) & 0xff);
      const text = encodeBase64Url(bytes);
      expect(text).not.toMatch(/[=+/]/);
      expect(decodeBase64Url(text)).toEqual(bytes);
    }
  });

  it('forgives padding and the plain Base64 alphabet, refuses the rest', () => {
    expect(decodeBase64Url('-_8=')).toEqual(Uint8Array.of(0xfb, 0xff));
    expect(decodeBase64Url('+/8')).toEqual(Uint8Array.of(0xfb, 0xff));
    expect(decodeBase64Url('a')).toBeUndefined();
    expect(decodeBase64Url('ab$c')).toBeUndefined();
  });
});

describe('decodeJwt', () => {
  it('reads the header, the payload and the signature', () => {
    const jwt = decoded(JWT_IO);
    expect(jwt.header).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(jwt.alg).toBe('HS256');
    expect(jwt.payload).toEqual({ sub: '1234567890', name: 'John Doe', iat: 1516239022 });
    expect(jwt.payloadText).toBe('{"sub":"1234567890","name":"John Doe","iat":1516239022}');
    expect(jwt.signature).toHaveLength(32);
    expect(jwt.signingInput).toBe(JWT_IO.split('.').slice(0, 2).join('.'));
  });

  it('takes a token out of a header line, quotes and line breaks', () => {
    expect(cleanToken(`Authorization: Bearer ${JWT_IO}`)).toBe(JWT_IO);
    expect(cleanToken(`  "${JWT_IO.slice(0, 40)}\n  ${JWT_IO.slice(40)}"  `)).toBe(JWT_IO);
    expect(decoded(`bearer ${JWT_IO}`).token).toBe(JWT_IO);
  });

  it('reads accents and emoji in UTF-8', () => {
    const token = `${part({ alg: 'none' })}.${part({ name: 'Zoé 😀' })}.`;
    expect(decoded(token).payload).toEqual({ name: 'Zoé 😀' });
    expect(decoded(token).signature).toHaveLength(0);
  });

  it('keeps a payload that is not a JSON object as text', () => {
    const token = `${part({ alg: 'HS256' })}.${encodeBase64Url(utf8('hello'))}.AAAA`;
    const jwt = decoded(token);
    expect(jwt.payload).toBeUndefined();
    expect(jwt.payloadText).toBe('hello');
  });

  it('says why a text is not a readable JWT', () => {
    const problem = (text: string): unknown => {
      const result = decodeJwt(text);
      return result.ok ? undefined : result.problem;
    };
    expect(problem('  ')).toEqual({ code: 'empty' });
    expect(problem('abc.def')).toEqual({ code: 'not-jwt', parts: 2 });
    expect(problem('a.b.c.d.e')).toEqual({ code: 'encrypted' });
    expect(problem('%%.e30.')).toEqual({ code: 'bad-base64', part: 'header' });
    expect(problem('.e30.')).toEqual({ code: 'bad-base64', part: 'header' });
    expect(problem('e30.%%.')).toEqual({ code: 'bad-base64', part: 'payload' });
    expect(problem('e30.e30.%%')).toEqual({ code: 'bad-base64', part: 'signature' });
    expect(problem(`${encodeBase64Url(Uint8Array.of(0xff))}.e30.`)).toEqual({
      code: 'bad-utf8',
      part: 'header',
    });
    expect(problem(`e30.${encodeBase64Url(Uint8Array.of(0xc3))}.`)).toEqual({
      code: 'bad-utf8',
      part: 'payload',
    });
    expect(problem(`${encodeBase64Url(utf8('{nope'))}.e30.`)).toEqual({
      code: 'bad-json',
      part: 'header',
    });
    expect(problem(`${part([1])}.e30.`)).toEqual({ code: 'not-object', part: 'header' });
    expect(problem('a'.repeat(MAX_TOKEN_LENGTH + 1))).toEqual({ code: 'too-long' });
  });
});

describe('claims', () => {
  const now = Date.UTC(2026, 11, 14, 12);
  const at = (date: number): number => date / 1000;

  it('tells an expired token, one not valid yet, and a valid one', () => {
    expect(timeStatus({ exp: at(now - 1000) }, now)).toEqual({
      state: 'expired',
      since: now - 1000,
    });
    expect(timeStatus({ exp: at(now) }, now).state).toBe('expired');
    expect(timeStatus({ nbf: at(now + 60_000) }, now)).toEqual({
      state: 'not-yet',
      from: now + 60_000,
    });
    expect(timeStatus({ exp: at(now + 1000), nbf: at(now - 1000) }, now)).toEqual({
      state: 'valid',
      until: now + 1000,
    });
    expect(timeStatus({}, now)).toEqual({ state: 'valid', until: undefined });
  });

  it('allows a leeway when asked', () => {
    expect(timeStatus({ exp: at(now - 30_000) }, now, 60).state).toBe('valid');
  });

  it('says when a time claim is not a number', () => {
    expect(timeStatus({ exp: '2026-12-14' }, now)).toEqual({ state: 'unreadable', claim: 'exp' });
    expect(timeStatus({ nbf: null }, now)).toEqual({ state: 'unreadable', claim: 'nbf' });
    expect(timeOf(1.5)).toBe(1500);
    expect(timeOf(Number.NaN)).toBeUndefined();
  });

  it('reads one or many audiences, and the lifetime', () => {
    expect(audiencesOf({ aud: 'api' })).toEqual(['api']);
    expect(audiencesOf({ aud: ['api', 3, 'web'] })).toEqual(['api', 'web']);
    expect(audiencesOf({})).toEqual([]);
    expect(lifetimeOf({ iat: 100, exp: 3700 })).toBe(3_600_000);
    expect(lifetimeOf({ nbf: 100, exp: 160 })).toBe(60_000);
    expect(lifetimeOf({ exp: 160 })).toBeUndefined();
    expect(lifetimeOf({ iat: 200, exp: 100 })).toBeUndefined();
  });
});

describe('JwtVerifier', () => {
  it('checks the jwt.io token with its secret, and refuses another', async () => {
    const jwt = decoded(JWT_IO);
    await expect(verifier.verify(jwt, 'your-256-bit-secret')).resolves.toEqual({ status: 'valid' });
    await expect(verifier.verify(jwt, 'another-secret')).resolves.toEqual({ status: 'invalid' });
    await expect(verifier.verify(jwt, '')).resolves.toEqual({ status: 'no-key' });
  });

  it('reads a secret written in base64url', async () => {
    const jwt = decoded(JWT_IO);
    const secret = encodeBase64Url(utf8('your-256-bit-secret'));
    await expect(verifier.verify(jwt, secret, 'base64url')).resolves.toEqual({ status: 'valid' });
    await expect(verifier.verify(jwt, 'not base64!', 'base64url')).resolves.toEqual({
      status: 'bad-secret',
    });
  });

  it.each(['HS384', 'HS512'] as const)('checks %s', async (alg) => {
    const key = await subtle.importKey('raw', utf8('s3cret'), ALGORITHMS[alg].import, false, [
      'sign',
    ]);
    const jwt = decoded(await signed(alg, key));
    await expect(verifier.verify(jwt, 's3cret')).resolves.toEqual({ status: 'valid' });
  });

  it.each([
    ['RS256', { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }],
    ['PS384', { name: 'RSA-PSS', hash: 'SHA-384' }],
  ] as const)('checks %s with a PEM or a JWK public key', async (alg, params) => {
    const pair = await subtle.generateKey(
      { ...params, modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1) },
      true,
      ['sign', 'verify'],
    );
    const jwt = decoded(await signed(alg, pair.privateKey));
    const pem = await pemOf(pair.publicKey);
    await expect(verifier.verify(jwt, pem)).resolves.toEqual({ status: 'valid' });
    const jwk = await subtle.exportKey('jwk', pair.publicKey);
    await expect(verifier.verify(jwt, JSON.stringify(jwk))).resolves.toEqual({ status: 'valid' });
    // A private JWK pasted by mistake still checks it.
    const priv = await subtle.exportKey('jwk', pair.privateKey);
    await expect(verifier.verify(jwt, JSON.stringify(priv))).resolves.toEqual({ status: 'valid' });

    const tampered = decoded(
      `${jwt.token.split('.')[0] ?? ''}.${part({ sub: 'root' })}.${jwt.token.split('.')[2] ?? ''}`,
    );
    await expect(verifier.verify(tampered, pem)).resolves.toEqual({ status: 'invalid' });
  });

  it.each([
    ['ES256', 'P-256'],
    ['ES384', 'P-384'],
    ['ES512', 'P-521'],
  ] as const)('checks %s, whose signature is r and s side by side', async (alg, namedCurve) => {
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve }, true, ['sign', 'verify']);
    const jwt = decoded(await signed(alg, pair.privateKey));
    expect(jwt.signature).toHaveLength(ALGORITHMS[alg].signatureLength ?? 0);
    await expect(verifier.verify(jwt, await pemOf(pair.publicKey))).resolves.toEqual({
      status: 'valid',
    });
  });

  it('checks EdDSA with Ed25519', async () => {
    const pair = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    const jwt = decoded(await signed('EdDSA', pair.privateKey));
    const jwk = await subtle.exportKey('jwk', pair.publicKey);
    await expect(verifier.verify(jwt, JSON.stringify(jwk))).resolves.toEqual({ status: 'valid' });
  });

  it('picks the key of the header’s kid in a key set', async () => {
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ]);
    const other = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ]);
    const jwt = decoded(await signed('ES256', pair.privateKey, { sub: 'zap' }, { kid: 'two' }));
    const set = {
      keys: [
        { ...(await subtle.exportKey('jwk', other.publicKey)), kid: 'one' },
        { ...(await subtle.exportKey('jwk', pair.publicKey)), kid: 'two' },
      ],
    };
    await expect(verifier.verify(jwt, JSON.stringify(set))).resolves.toEqual({ status: 'valid' });
    expect(readPublicKey(JSON.stringify(set))).toBeUndefined();
  });

  it('refuses a key that is not one, or not for this algorithm', async () => {
    const pair = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ]);
    const jwt = decoded(await signed('ES256', pair.privateKey));
    await expect(verifier.verify(jwt, 'hello')).resolves.toEqual({ status: 'bad-key' });
    await expect(verifier.verify(jwt, '{nope')).resolves.toEqual({ status: 'bad-key' });
    await expect(verifier.verify(jwt, '   ')).resolves.toEqual({ status: 'no-key' });
    const p384 = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, true, [
      'sign',
      'verify',
    ]);
    await expect(verifier.verify(jwt, await pemOf(p384.publicKey))).resolves.toEqual({
      status: 'bad-key',
    });
    expect(
      readPublicKey('-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----'),
    ).toBeUndefined();
  });

  it('says a token without signature has nothing to check, and an unknown alg is unknown', async () => {
    await expect(verifier.verify(decoded(`${part({ alg: 'none' })}.e30.`), 'x')).resolves.toEqual({
      status: 'unsigned',
    });
    await expect(verifier.verify(decoded(`${part({ alg: 'HS1' })}.e30.`), 'x')).resolves.toEqual({
      status: 'unsupported',
      alg: 'HS1',
    });
    await expect(verifier.verify(decoded(`${part({})}.e30.`), 'x')).resolves.toEqual({
      status: 'unsupported',
      alg: undefined,
    });
  });

  it('refuses a signature of the wrong length without asking Web Crypto', async () => {
    const short = decoded(`${JWT_IO.split('.').slice(0, 2).join('.')}.AAAA`);
    await expect(verifier.verify(short, 'your-256-bit-secret')).resolves.toEqual({
      status: 'invalid',
    });
  });

  it('names the key each algorithm needs', () => {
    expect(keyKindOf('HS256')).toBe('secret');
    expect(keyKindOf('ES256')).toBe('public');
    expect(keyKindOf('none')).toBeUndefined();
    expect(keyKindOf(undefined)).toBeUndefined();
  });
});
