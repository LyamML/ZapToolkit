import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { encodeBase64Url } from '../../engines/jwt/Base64Url';
import { JwtVerifier } from '../../engines/jwt/JwtVerifier';
import { EXAMPLE_SECRET, EXAMPLE_TOKEN } from './example';
import { Jwt, type ClipboardAccess } from './Jwt';
import { JwtSession } from './JwtSession';
import { duration, relativeTime } from './timeText';

/** 14 December 2026, noon UTC. */
const NOW = Date.UTC(2026, 11, 14, 12);

const part = (value: unknown): string =>
  encodeBase64Url(new TextEncoder().encode(JSON.stringify(value)));

function token(payload: Record<string, unknown>, header: Record<string, unknown> = {}): string {
  return `${part({ alg: 'HS256', typ: 'JWT', ...header })}.${part(payload)}.${'A'.repeat(43)}`;
}

interface Setup {
  readonly locale?: Locale;
  readonly clipboard?: ClipboardAccess | null;
  readonly crypto?: boolean;
}

function setup({ locale = 'en', clipboard, crypto = true }: Setup = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const readText = vi.fn<() => Promise<string>>(() => Promise.resolve(EXAMPLE_TOKEN));
  const writer = clipboard === null ? undefined : (clipboard ?? { writeText, readText });
  const session = new JwtSession({
    verifier: crypto ? new JwtVerifier(globalThis.crypto.subtle) : undefined,
    now: () => NOW,
  });
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <Jwt session={session} clipboard={writer} />
    </LocaleContext.Provider>,
  );
  const field = screen.getByRole('textbox', { name: locale === 'en' ? 'Token' : 'Jeton' });
  return { ...view, user, session, writeText, readText, field };
}

describe('Jwt', () => {
  it('asks for a token, and shows nothing else before one', () => {
    setup();
    expect(screen.getByText(/Paste a JWT/u)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Header' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });

  it('reads the example: header, claims, validity, and a verified signature', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Example' }));
    const header = screen.getByRole('region', { name: 'Header' });
    expect(within(header).getByLabelText('Header')).toHaveTextContent('"alg": "HS256"');
    const payload = screen.getByRole('region', { name: 'Payload' });
    expect(within(payload).getByLabelText('Payload')).toHaveTextContent('"name": "Camille Martin"');
    expect(within(payload).getByText('Issuer')).toBeInTheDocument();
    expect(within(payload).getByText('https://auth.example.com')).toBeInTheDocument();
    expect(screen.getByText('Valid, expires in 10 years')).toBeInTheDocument();
    expect(screen.getByText('Lifetime: 10 years')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Secret' })).toHaveValue(EXAMPLE_SECRET);
    expect(await screen.findByText(/^Signature verified/u)).toBeInTheDocument();
  });

  it('says the signature is invalid with another secret', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Example' }));
    const secret = screen.getByRole('textbox', { name: 'Secret' });
    await user.type(secret, 'x');
    expect(await screen.findByText(/^Invalid signature/u)).toBeInTheDocument();
    await user.clear(secret);
    expect(await screen.findByText('Type the key to check the signature.')).toBeInTheDocument();
  });

  it('tells an expired token and a token not valid yet', async () => {
    const { user, field } = setup();
    await user.click(field);
    await user.paste(token({ iat: NOW / 1000 - 7200, exp: NOW / 1000 - 3600 }));
    expect(screen.getByText('Expired 1 hour ago')).toBeInTheDocument();
    await user.clear(field);
    await user.paste(token({ nbf: NOW / 1000 + 120 }));
    expect(screen.getByText('Not valid yet: starts in 2 minutes')).toBeInTheDocument();
  });

  it('takes the token out of an Authorization line', async () => {
    const { user, field } = setup();
    await user.click(field);
    await user.paste(`Authorization: Bearer ${token({ sub: 'abc' })}`);
    expect(screen.getByText('Subject')).toBeInTheDocument();
    expect(screen.getByText('abc')).toBeInTheDocument();
  });

  it('says why a text is not a JWT', async () => {
    const { user, field } = setup();
    await user.type(field, 'hello.world');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'A JWT has three parts separated by dots; this text has 2.',
    );
    expect(field).toHaveAttribute('aria-invalid', 'true');
    await user.clear(field);
    await user.type(field, 'a.b.c.d.e');
    expect(screen.getByRole('alert')).toHaveTextContent(/encrypted/u);
  });

  it('warns that a token with alg none proves nothing', async () => {
    const { user, field } = setup();
    await user.click(field);
    await user.paste(`${part({ alg: 'none' })}.${part({ sub: 'root' })}.`);
    expect(screen.getByText(/^Not signed/u)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Secret' })).not.toBeInTheDocument();
  });

  it('asks for a public key for RS256, and says when it cannot be read', async () => {
    const { user, field } = setup();
    await user.click(field);
    await user.paste(token({ sub: 'x' }, { alg: 'RS256' }));
    const key = screen.getByRole('textbox', { name: 'Public key' });
    await user.type(key, 'not a key');
    expect(await screen.findByText(/^This key cannot be read/u)).toBeInTheDocument();
  });

  it('copies the header and the payload, indented', async () => {
    const { user, writeText } = setup();
    await user.click(screen.getByRole('button', { name: 'Example' }));
    await user.click(screen.getByRole('button', { name: 'Copy · Payload' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('\n  "sub": "user-4821"'));
    expect(screen.getByRole('button', { name: 'Copied · Payload' })).toBeInTheDocument();
  });

  it('pastes from the clipboard, and clears the token and the key', async () => {
    const { user, field, session } = setup();
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    await waitFor(() => {
      expect(field).toHaveValue(EXAMPLE_TOKEN);
    });
    session.setKey('k');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
    expect(session.getState().key).toBe('');
  });

  it('says when the browser cannot check signatures', async () => {
    const { user } = setup({ crypto: false });
    await user.click(screen.getByRole('button', { name: 'Example' }));
    expect(screen.getByText(/Web Crypto is missing/u)).toBeInTheDocument();
  });

  it('speaks French', async () => {
    const { user } = setup({ locale: 'fr' });
    await user.click(screen.getByRole('button', { name: 'Exemple' }));
    expect(screen.getByText('Valide, expire dans 10 ans')).toBeInTheDocument();
    expect(screen.getByText('Émetteur')).toBeInTheDocument();
    expect(await screen.findByText(/^Signature vérifiée/u)).toBeInTheDocument();
  });

  it('reads the validity again as time goes by', () => {
    vi.useFakeTimers();
    try {
      let now = NOW;
      const session = new JwtSession({ verifier: undefined, now: () => now });
      render(
        <LocaleContext.Provider value="en">
          <Jwt session={session} clipboard={undefined} />
        </LocaleContext.Provider>,
      );
      act(() => {
        session.setInput(token({ exp: NOW / 1000 + 10 }));
      });
      expect(screen.getByText('Valid, expires in 10 seconds')).toBeInTheDocument();
      now += 20_000;
      act(() => {
        vi.advanceTimersByTime(15_000);
      });
      expect(screen.getByText('Expired 10 seconds ago')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('JwtSession', () => {
  it('drops the answer for an older key', async () => {
    const session = new JwtSession({
      verifier: new JwtVerifier(globalThis.crypto.subtle),
      now: () => NOW,
    });
    session.setInput(EXAMPLE_TOKEN);
    session.setKey('wrong');
    session.setKey(EXAMPLE_SECRET);
    await waitFor(() => {
      expect(session.getState().check).toEqual({ status: 'done', result: { status: 'valid' } });
    });
  });
});

describe('time texts', () => {
  it('writes spans in their largest unit', () => {
    expect(relativeTime(NOW - 90_000, NOW, 'en')).toBe('1 minute ago');
    expect(relativeTime(NOW + 3 * 86_400_000, NOW, 'fr')).toBe('dans 3 jours');
    expect(relativeTime(NOW, NOW, 'en')).toBe('now');
    expect(duration(3_600_000, 'en')).toBe('1 hour');
    expect(duration(500, 'fr')).toMatch(/^0\sseconde$/u);
  });
});
