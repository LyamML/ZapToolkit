import caddyfile from '../../../Caddyfile?raw';

/** Every source file of the site but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
);

function filesContaining(pattern: RegExp): string[] {
  return SOURCES.filter(([, text]) => pattern.test(text)).map(([path]) => path);
}

function header(name: string): string | undefined {
  return new RegExp(`${name} "([^"]+)"`).exec(caddyfile)?.[1];
}

describe('QR tool security rules (D-043 § 2)', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(50);
  });

  it('asks for the camera in one place only: CameraSession', () => {
    const calls = SOURCES.flatMap(([path, text]) =>
      [...text.matchAll(/\.getUserMedia\(/g)].map(() => path),
    );

    expect(calls).toEqual(['/src/tools/qr-codes/CameraSession.ts']);
  });

  it('never renders HTML from a string, nor evaluates code', () => {
    expect(filesContaining(/dangerouslySetInnerHTML|\.innerHTML\b|\.outerHTML\b/)).toEqual([]);
    expect(filesContaining(/\beval\(|new Function\(/)).toEqual([]);
  });

  it('allows the camera to the site itself, and nothing else changes', () => {
    expect(header('Permissions-Policy')).toBe(
      'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
    );
  });

  it('keeps the exact CSP: WebAssembly for the image encoders only (D-050), no eval', () => {
    const csp = header('Content-Security-Policy') ?? '';

    expect(csp).toBe(
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; " +
        "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; " +
        "worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; " +
        "frame-ancestors 'none'; upgrade-insecure-requests",
    );
    expect(csp).not.toMatch(/'unsafe-eval'|'unsafe-inline'/);
  });
});
